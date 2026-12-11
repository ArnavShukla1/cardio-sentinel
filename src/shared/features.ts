import { z } from "zod";

// PLACEHOLDER. Replace with the exact feature schema exported with the Stage 1 model.
// Keep SI units in every description: the extraction prompt is built from this schema.
// Fields not found in the note stay null and are reported as imputedFields.
export const PatientFeatures = z.object({
  age: z.number().int().min(0).max(120).nullable().describe("Age in years"),
  sex: z.enum(["M", "F"]).nullable(),
  troponin_ng_l: z.number().min(0).nullable().describe("High-sensitivity troponin I (ng/L)"),
  heart_rate: z.number().min(0).max(300).nullable().describe("Heart rate (beats/min)"),
  systolic_bp: z.number().min(0).max(300).nullable().describe("Systolic BP (mmHg)"),
});
export type PatientFeatures = z.infer<typeof PatientFeatures>;
