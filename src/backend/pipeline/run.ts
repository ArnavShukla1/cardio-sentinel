import type { Patient } from "@/shared/types";
import { extractFeatures } from "@/backend/extraction/extract";
import { predict } from "@/backend/model/predict";
import { getPatient, savePatient } from "@/backend/store/store";
import { withUpdates } from "./updates";

/**
 * Runs on intake and whenever the note changes:
 *   1. extraction/extract  -> features (the record extracted from the note)
 *   2. rescore()           -> probability + drivers from that record plus posted results
 *   3. TODO rag + LLM sections -> analysis (only when shouldRerunLlm)
 *   4. TODO alerts             -> in-app alert when risk crosses the threshold upward
 * TODO: debounce (config.debounceMs).
 * Writes results back to the store and returns the updated patient.
 */
export async function runPipeline(patientId: string): Promise<Patient> {
  const before = getPatient(patientId);
  if (!before) throw new Error(`patient ${patientId} not found`);
  if (!before.note.trim()) return before; // nothing to extract; Cohere rejects empty messages

  const { features, admissionReason } = await extractFeatures(before.note);

  // The patient may have changed during the Cohere call. Merge into the current copy, and let a
  // newer run (note changed) or a removal win instead of writing back a stale one.
  const current = getPatient(patientId);
  if (!current || current.note !== before.note) return current ?? before;

  savePatient({
    ...current,
    age: features.age ?? current.age,
    sex: features.sex ?? current.sex,
    admissionReason: current.admissionReason || admissionReason || "",
    features,
  });
  return rescore(patientId);
}

/**
 * Scores the patient's latest data (note record plus posted results) and appends to riskHistory.
 * Cheap and local, so it runs on every update. If the data changes while the model is running,
 * this result is stale: it is dropped and the newer run's result is kept.
 */
export async function rescore(patientId: string): Promise<Patient> {
  const before = getPatient(patientId);
  if (!before?.features) throw new Error(`patient ${patientId} has no record to score yet`);

  const model = await predict(withUpdates(before.features, before.events));

  const current = getPatient(patientId);
  if (!current || current.features !== before.features || current.events !== before.events) return current ?? before;
  const after: Patient = {
    ...current,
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
