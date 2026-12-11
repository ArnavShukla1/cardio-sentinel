import { z } from "zod";
import { PatientFeatures } from "@/shared/features";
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

const SYSTEM = `You extract structured data from hospital admission notes.
Only use values stated in the note. Use null for anything not stated. Never guess or infer a number.
Convert every value to the unit in its field description.
If a value was measured more than once, use the latest one unless the field description says otherwise.`;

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
      temperature: 0, // same note -> same features on every run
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

/** A value that fails validation (wrong type, out of range) becomes null instead of failing the admission. */
export function validate(raw: Record<string, unknown>) {
  const first = Extraction.safeParse(raw);
  if (first.success) return first.data;
  const bad = new Set(first.error.issues.map((i) => String(i.path[0])));
  const nulled = Object.fromEntries(Object.keys(Extraction.shape).map((k) => [k, bad.has(k) ? null : (raw[k] ?? null)]));
  return Extraction.parse(nulled);
}
