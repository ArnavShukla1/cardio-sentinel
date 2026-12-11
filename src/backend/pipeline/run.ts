import type { Patient } from "@/shared/types";
import { extractFeatures } from "@/backend/extraction/extract";
import { predict } from "@/backend/model/predict";
import { getPatient, savePatient } from "@/backend/store/store";
import { alertsFor, dispatch } from "@/backend/alerts/alert";
import { config } from "@/backend/config";
import { withUpdates } from "./updates";

/**
 * Runs on intake and whenever the note changes:
 *   1. extraction/extract  -> features (the record extracted from the note)
 *   2. rescore()           -> probability + drivers from that record plus posted results
 *   3. alerts (in rescore)     -> in-app alert + phone push when risk crosses the threshold upward
 *   4. TODO rag + LLM sections -> analysis (only when shouldRerunLlm; marked spot in rescore, PR #19)
 * No debounce: scoring is local and cheap. Add one (config.debounceMs) around the LLM step if it gets expensive.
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
  return rescore(patientId, current);
}

/**
 * Scores the patient's latest data (note record plus posted results) and appends to riskHistory.
 * Cheap and local, so it runs on every update. If the data changes while the model is running,
 * this result is stale: it is dropped and the newer run's result is kept (and raises any alert).
 * Raises the threshold alert here, so every scoring path gets it exactly once.
 * `prev` is the patient before the caller changed the record, for shouldRerunLlm; defaults to now.
 */
export async function rescore(patientId: string, prev?: Patient): Promise<Patient> {
  const before = getPatient(patientId);
  if (!before?.features) throw new Error(`patient ${patientId} has no record to score yet`);

  const model = await predict(withUpdates(before.features, before.events));

  const current = getPatient(patientId);
  if (!current || current.features !== before.features || current.events !== before.events) return current ?? before;
  const scored: Patient = {
    ...current,
    model,
    riskHistory: [...current.riskHistory, { at: new Date().toISOString(), probability: model.probability }],
  };
  const alerts = alertsFor(before, scored);
  const after: Patient = { ...scored, alerts: [...scored.alerts, ...alerts] };
  savePatient(after);
  dispatch(alerts); // phone push, not awaited

  if (shouldRerunLlm(prev ?? before, after)) {
    // PR #19: call analyze(after) here, then save its result only if the record is unchanged (same guard as above).
  }
  return after;
}

/** The scored record: note features plus posted results (patient_report events are not scored). */
const record = (p: Patient) => JSON.stringify([p.features, p.events.flatMap((e) => e.update ?? [])]);

/** True when risk moved by config.rerunRiskDelta, crossed the alert threshold (either way), or the scored record changed. */
export function shouldRerunLlm(before: Patient, after: Patient): boolean {
  const b = before.model?.probability;
  const a = after.model?.probability;
  if (a == null) return false; // nothing scored, nothing to explain
  if (b == null || record(before) !== record(after)) return true;
  return Math.abs(a - b) >= config.rerunRiskDelta || (b >= config.alertThreshold) !== (a >= config.alertThreshold);
}
