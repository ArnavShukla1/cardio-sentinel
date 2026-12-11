import type { Patient } from "@/shared/types";
import { extractFeatures } from "@/backend/extraction/extract";
import { predict } from "@/backend/model/predict";
import { getPatient, savePatient } from "@/backend/store/store";

/**
 * Runs on intake and on every update:
 *   1. extraction/extract  -> features
 *   2. model/predict       -> probability + drivers (always)
 *   3. TODO rag + LLM sections -> analysis (only when shouldRerunLlm)
 *   4. TODO alerts             -> in-app alert when risk crosses the threshold upward
 * TODO: debounce (config.debounceMs) and score only events available now, once updates exist.
 * Writes results back to the store and returns the updated patient.
 */
export async function runPipeline(patientId: string): Promise<Patient> {
  const before = getPatient(patientId);
  if (!before) throw new Error(`patient ${patientId} not found`);

  const { features, admissionReason } = await extractFeatures(before.note);
  const model = await predict(features);

  const after: Patient = {
    ...before,
    age: features.age ?? before.age,
    sex: features.sex ?? before.sex,
    admissionReason: before.admissionReason || admissionReason || "",
    features,
    model,
    riskHistory: [...before.riskHistory, { at: new Date().toISOString(), probability: model.probability }],
  };
  savePatient(after);
  return after;
}

/** True when risk moved by config.rerunRiskDelta, crossed the threshold, or features changed. */
export function shouldRerunLlm(before: Patient, after: Patient): boolean {
  throw new Error(`not implemented: shouldRerunLlm (${before.id}, ${after.id})`);
}
