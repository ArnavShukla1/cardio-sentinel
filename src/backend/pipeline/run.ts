import type { Patient } from "@/shared/types";
import { extractFeatures } from "@/backend/extraction/extract";
import { predict } from "@/backend/model/predict";
import { getPatient, listPatients, savePatient } from "@/backend/store/store";
import { alertsFor, dispatch } from "@/backend/alerts/alert";
import { config } from "@/backend/config";
import { analyze } from "@/backend/rag/analyze";
import { proposeTreatment } from "@/backend/rag/treatment";
import { nextTest } from "@/backend/model/nextTest";
import { seedPatients } from "@/backend/store/seed";
import { withUpdates } from "./updates";

/**
 * Runs on intake and whenever the note changes:
 *   1. extraction/extract  -> features (the record extracted from the note)
 *   2. rescore()           -> probability + drivers from that record plus posted results
 *   3. alerts (in rescore)     -> in-app alert + phone push when risk crosses the threshold upward
 *   4. rag/analyze + nextTest -> analysis, rag/treatment -> treatmentPlan (elevated/high only) (only when
 *      shouldRerunLlm; in the background from rescore)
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

  // Seeded patients start with hand-checked panels (seed-panels.json): skip their first scoring, re-run on new data.
  if (!(SEEDED.has(patientId) && !before.model) && shouldRerunLlm(prev ?? before, after)) {
    void refresh(after, "analysis", async () => {
      const [analysis, test] = await Promise.all([analyze(after), nextTest(after)]);
      return { analysis: { ...analysis, nextTest: test }, analysisError: null };
    }, (current, msg) => (current.analysis ? {} : { analysisError: msg }));
    void refresh(after, "treatment plan", async () => ({ treatmentPlan: await proposeTreatment(after) }), // [] when low risk
      (current) => (current.treatmentPlan ? {} : { treatmentPlan: [] }));
  }
  return after;
}

/**
 * Background (not awaited by the request): runs an LLM step and saves its fields only if the scored record is
 * unchanged meanwhile. On failure the previous value stays. Never throws.
 */
async function refresh(
  scored: Patient,
  what: string,
  run: () => Promise<Partial<Patient>>,
  onFail: (current: Patient, message: string) => Partial<Patient>, // so the UI stops showing "loading" when nothing came
): Promise<void> {
  const save = (fields: (current: Patient) => Partial<Patient>) => {
    const current = getPatient(scored.id);
    if (!current || current.features !== scored.features || current.events !== scored.events) return;
    savePatient({ ...current, ...fields(current) });
  };
  try {
    const fields = await run();
    save(() => fields);
  } catch (e) {
    console.error(`${what} for ${scored.id} failed, keeping the previous one:`, (e as Error).message);
    save((current) => onFail(current, (e as Error).message));
  }
}

/** The scored record: note features plus posted results (patient_report events are not scored). */
const record = (p: Patient) => JSON.stringify([p.features, p.events.flatMap((e) => e.update ?? [])]);

const SEEDED = new Set(seedPatients.map((p) => p.id));

let scoring: Promise<void> | null = null;

/**
 * Scores every patient with a record but no model result yet: the seeded board on first listing, or an admission
 * whose scoring failed. Local model service only, no Cohere. Never throws: if the service is down they stay
 * unscored and the next listing retries. Concurrent callers share one run, so riskHistory gets one point each.
 */
export function scoreUnscored(): Promise<void> {
  const todo = listPatients().filter((p) => p.features && !p.model);
  if (!todo.length) return Promise.resolve();
  return (scoring ??= Promise.all(todo.map((p) => rescore(p.id).catch((e) => console.error(`scoring bed ${p.bed} failed:`, (e as Error).message))))
    .then(() => {})
    .finally(() => (scoring = null)));
}

/** True when risk moved by config.rerunRiskDelta, crossed the alert threshold (either way), or the scored record changed. */
export function shouldRerunLlm(before: Patient, after: Patient): boolean {
  const b = before.model?.probability;
  const a = after.model?.probability;
  if (a == null) return false; // nothing scored, nothing to explain
  if (b == null || record(before) !== record(after)) return true;
  return Math.abs(a - b) >= config.rerunRiskDelta || (b >= config.alertThreshold) !== (a >= config.alertThreshold);
}
