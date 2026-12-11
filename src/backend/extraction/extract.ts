import { z } from "zod";
import { Ecg, ImagingOrder, LabResult, LAB_UNITS, PatientFeatures, Vital, VITAL_UNITS } from "@/shared/features";
import { config } from "@/backend/config";
import { co, responseText, withBackoff } from "@/backend/cohere/client";

// Model features plus the fields the UI needs that the model does not use.
const Extraction = PatientFeatures.extend({
  admission_reason: z.string().nullable().describe("Reason for admission, a few words"),
});

// Cohere's structured output rejects numeric range constraints, so they are dropped from the schema
// sent to the model. zod still enforces them on the response in validate().
const UNSUPPORTED = new Set(["minimum", "maximum", "exclusiveMinimum", "exclusiveMaximum", "$schema"]);
const stripUnsupported = (node: unknown): unknown =>
  Array.isArray(node)
    ? node.map(stripUnsupported)
    : node && typeof node === "object"
      ? Object.fromEntries(Object.entries(node).filter(([k]) => !UNSUPPORTED.has(k)).map(([k, v]) => [k, stripUnsupported(v)]))
      : node;
const JSON_SCHEMA = stripUnsupported(z.toJSONSchema(Extraction)) as Record<string, unknown>;

const SYSTEM = `You extract structured data from hospital admission notes for a heart attack risk model. The note may be free text, a PDF copy, a table, JSON or any other format.
Only use values stated in the note. Use null for anything not stated. Never guess or infer a number.
Labs: list EVERY measurement as its own entry, including every repeat troponin, in the unit below. Never merge repeats. Leave out tests that are pending, ordered or not yet resulted: never record them as 0.
${Object.entries(LAB_UNITS).map(([k, u]) => `- ${k}: ${u}`).join("\n")}
Vitals: list every measurement. Blood pressure 148/92 is sbp 148 and dbp 92.
${Object.entries(VITAL_UNITS).map(([k, u]) => `- ${k}: ${u}`).join("\n")}
Times: hours after presentation (arrival = 0). "Initial"/"on arrival" = 0 for vitals; a repeat "3 hours later" = 3. Null if unclear.
ECG: map findings to the allowed values; "ST elevation" is st_segment Elevation, "T-wave inversion" is t_wave Inverted.
Comorbidities and admission reasons: choose only from the allowed lists. Map synonyms: type 1/2 diabetes is Diabetes; CKD or renal insufficiency is Chronic kidney disease; peripheral arterial disease or claudication is Peripheral vascular disease; CHF or heart failure is Congestive heart failure; stroke or TIA is Cerebrovascular disease; COPD or asthma is Chronic pulmonary disease, including COPD; cancer is Malignancy.
complaint_text: two parts. First, the symptoms the patient HAS, in plain words from the note; leave out anything denied or absent (write nothing about chest pain if they deny it). Then a sentence starting "Medical history includes" listing every past condition and cardiac risk factor in the note: hypertension, dyslipidemia, diabetes, kidney disease, heart failure, stroke, peripheral arterial disease, coronary disease, current or former smoking, and family history of heart disease (e.g. "family history of myocardial infarction"). No lab values, no medications.`;

export interface ExtractionResult {
  features: PatientFeatures;
  admissionReason: string | null;
}

/**
 * Note -> model feature schema, using Cohere chat with structured JSON output,
 * validated with the zod schema in shared/features.ts. Fields not found stay null.
 */
export async function extractFeatures(note: string): Promise<ExtractionResult> {
  const res = await withBackoff(() =>
    co.chat({
      model: config.chatModel,
      temperature: 0, // same note, same extraction: keeps demo scores stable
      messages: [
        { role: "system", content: SYSTEM },
        { role: "user", content: note },
      ],
      responseFormat: { type: "json_object", jsonSchema: JSON_SCHEMA },
    }, { timeoutInSeconds: 30 }), // a hung call must not hold a bed for the SDK's default 5 minutes
  );
  const { admission_reason, ...features } = validate(JSON.parse(responseText(res.message.content)));
  return { features, admissionReason: admission_reason };
}

/**
 * Keep everything valid, drop only what is not: a bad scalar becomes null, a bad list item is removed,
 * a bad ECG field becomes null. One misread value never fails the admission.
 */
export function validate(raw: Record<string, unknown>) {
  const r = (raw ?? {}) as Record<string, unknown>;
  const ok = <T>(schema: z.ZodType<T>, v: unknown): T | null => {
    const p = schema.safeParse(v);
    return p.success ? p.data : null;
  };
  const list = <T>(schema: z.ZodType<T>, v: unknown): T[] =>
    (Array.isArray(v) ? v : []).map((x) => ok(schema, x)).filter((x): x is T => x !== null);
  const S = PatientFeatures.shape;
  const ecgRaw = r.ecg && typeof r.ecg === "object" ? (r.ecg as Record<string, unknown>) : null;
  const ecg = ecgRaw
    ? (Object.fromEntries(
        Object.entries(Ecg.shape).map(([k, schema]) => [k, ok(schema as z.ZodType, ecgRaw[k] ?? null)]),
      ) as z.infer<typeof Ecg>)
    : null;
  return {
    age: ok(S.age, r.age ?? null),
    sex: ok(S.sex, r.sex ?? null),
    complaint_text: typeof r.complaint_text === "string" ? r.complaint_text : "",
    admission_reasons: [...new Set(list(S.admission_reasons.element, r.admission_reasons))],
    comorbidities: [...new Set(list(S.comorbidities.element, r.comorbidities))],
    labs: list(LabResult, r.labs),
    vitals: list(Vital, r.vitals),
    ecg: ecg && Object.values(ecg).some((v) => v !== null) ? ecg : null,
    imaging: list(ImagingOrder, r.imaging),
    admission_reason: ok(z.string().nullable(), r.admission_reason ?? null),
  };
}
