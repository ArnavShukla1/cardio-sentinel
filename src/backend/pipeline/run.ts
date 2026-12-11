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
  if (!before.note.trim()) return before; // nothing to extract; Cohere rejects empty messages

  const { features, admissionReason } = await extractFeatures(before.note);
  const model = await predict(features);

  // The patient may have changed during the Cohere call. Merge into the current copy, and let a
  // newer run (note changed) or a removal win instead of writing back a stale one.
  const current = getPatient(patientId);
  if (!current || current.note !== before.note) return current ?? before;

  const after: Patient = {
    ...current,
    age: features.age ?? current.age,
    sex: features.sex ?? current.sex,
    admissionReason: current.admissionReason || admissionReason || "",
    features,
    model,
    riskHistory: [...current.riskHistory, { at: new Date().toISOString(), probability: model.probability }],
  };
  savePatient(after);
  return after;
}

/** True when risk moved by config.rerunRiskDelta, crossed the threshold, or features changed. */
export function shouldRerunLlm(before: Patient, after: Patient): boolean {
  throw new Error(`not implemented: shouldRerunLlm (${before.id}, ${after.id})`);
}
