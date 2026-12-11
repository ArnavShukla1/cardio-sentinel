import type { PatientFeatures } from "@/shared/features";

/**
 * Note -> model feature schema, using Cohere chat with structured JSON output,
 * validated with the zod schema in shared/features.ts. Fields not found stay null.
 */
export async function extractFeatures(note: string): Promise<PatientFeatures> {
  throw new Error(`not implemented: extractFeatures (${note.length} chars)`);
}
