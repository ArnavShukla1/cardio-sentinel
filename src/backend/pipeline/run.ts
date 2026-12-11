import type { Patient } from "@/shared/types";
import { extractRecord } from "@/backend/extraction/extract";
import { predict } from "@/backend/model/predict";
import { getPatient, savePatient } from "@/backend/store/store";

/**
 * Runs on intake and on every update:
 *   1. extraction/extract  -> record (training-table shape)
 *   2. model/predict       -> features + probability + drivers (always)
 *   3. TODO rag + LLM sections -> analysis (only when shouldRerunLlm)
 *   4. TODO alerts             -> in-app alert when risk crosses the threshold upward
 * TODO: debounce (config.debounceMs) and score only events available now, once updates exist.
 * Writes results back to the store and returns the updated patient.
 */
export async function runPipeline(patientId: string): Promise<Patient> {
  const before = getPatient(patientId);
  if (!before) throw new Error(`patient ${patientId} not found`);
  if (!before.note.trim()) return before; // nothing to extract; Cohere rejects empty messages

  const record = await extractRecord(before.note);
  const model = predict(record);

  // The patient may have changed during the Cohere call. Merge into the current copy, and let a
  // newer run (note changed) or a removal win instead of writing back a stale one.
  const current = getPatient(patientId);
  if (!current || current.note !== before.note) return current ?? before;

  const after: Patient = {
    ...current,
    age: record.age ?? current.age,
    sex: record.sex ?? current.sex,
    admissionReason: current.admissionReason || record.admission_reason_text || "",
    record,
    model,
    riskHistory: [...current.riskHistory, { at: new Date().toISOString(), probability: model.probability }],
  };
  savePatient(after);
  return after;
}

/** True when risk moved by config.rerunRiskDelta, crossed the threshold, or the record changed. */
export function shouldRerunLlm(before: Patient, after: Patient): boolean {
  throw new Error(`not implemented: shouldRerunLlm (${before.id}, ${after.id})`);
}
