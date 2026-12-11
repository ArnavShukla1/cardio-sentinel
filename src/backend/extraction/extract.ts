import { z } from "zod";
import { Ecg, ImagingRow, LabRow, PatientRecord, VitalRow } from "@/shared/record";
import { config } from "@/backend/config";
import { co, responseText, withBackoff } from "@/backend/cohere/client";

// Cohere's structured output rejects numeric range constraints, so they are dropped from the schema
// sent to the model. zod still enforces them on the response in validate().
const UNSUPPORTED = new Set(["minimum", "maximum", "exclusiveMinimum", "exclusiveMaximum", "$schema"]);
const stripUnsupported = (node: unknown): unknown =>
  Array.isArray(node)
    ? node.map(stripUnsupported)
    : node && typeof node === "object"
      ? Object.fromEntries(Object.entries(node).filter(([k]) => !UNSUPPORTED.has(k)).map(([k, v]) => [k, stripUnsupported(v)]))
      : node;
const JSON_SCHEMA = stripUnsupported(z.toJSONSchema(PatientRecord)) as Record<string, unknown>;

const SYSTEM = `You turn hospital admission notes into structured records for a heart attack risk model.
Only use what the note states. Use null or an empty list for anything not stated. Never guess or infer a number.
Record every measurement of a lab or vital as its own row with its time, including repeats.
Convert every value to the unit in its field description.
Map conditions and concerns to the listed categories only; leave out anything that has no matching category.`;

/** Note -> a record shaped like the training tables, using Cohere structured output, validated with zod. */
export async function extractRecord(note: string): Promise<PatientRecord> {
  const res = await withBackoff(() =>
    co.chat(
      {
        model: config.chatModel,
        temperature: 0, // same note -> same record on every run
        messages: [
          { role: "system", content: SYSTEM },
          { role: "user", content: note },
        ],
        responseFormat: { type: "json_object", jsonSchema: JSON_SCHEMA },
      },
      { timeoutInSeconds: 30 }, // a hung call must not hold a bed for the SDK's default 5 minutes
    ),
  );
  return validate(JSON.parse(responseText(res.message.content)));
}

/**
 * Keeps what is valid instead of failing the admission: a bad scalar becomes null,
 * a bad row or list item is dropped, a bad ECG field becomes null.
 */
export function validate(raw: Record<string, unknown>): PatientRecord {
  const keep = <T>(s: z.ZodType<T>, v: unknown): T | null => {
    const r = s.safeParse(v);
    return r.success ? r.data : null;
  };
  const rows = <T>(s: z.ZodType<T>, v: unknown): T[] =>
    Array.isArray(v) ? v.map((x) => keep(s, x)).filter((x): x is T => x !== null) : [];
  const shape = PatientRecord.shape;
  const e = raw.ecg && typeof raw.ecg === "object" ? (raw.ecg as Record<string, unknown>) : null;
  const ecgField = (k: Exclude<keyof typeof Ecg.shape, "hours">) => keep<string | null>(Ecg.shape[k], e?.[k]);
  return {
    age: keep(shape.age, raw.age),
    sex: keep(shape.sex, raw.sex),
    admission_reason_text: keep(shape.admission_reason_text, raw.admission_reason_text),
    admission_reasons: rows(shape.admission_reasons.element, raw.admission_reasons),
    comorbidities: rows(shape.comorbidities.element, raw.comorbidities),
    complaint_text: keep(z.string(), raw.complaint_text) ?? "",
    labs: rows(LabRow, raw.labs),
    vitals: rows(VitalRow, raw.vitals),
    imaging: rows(ImagingRow, raw.imaging),
    ecg:
      e && keep(Ecg.shape.hours, e.hours) !== null
        ? {
            hours: e.hours as number,
            rhythm: ecgField("rhythm"),
            st_segment: ecgField("st_segment"),
            t_wave: ecgField("t_wave"),
            q_wave: ecgField("q_wave"),
            affected_region: ecgField("affected_region"),
            conduction_abnormality: ecgField("conduction_abnormality"),
          }
        : null,
  };
}
