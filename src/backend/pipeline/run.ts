import type { Analysis, Patient } from "@/shared/types";
import { extractFeatures } from "@/backend/extraction/extract";
import { predict } from "@/backend/model/predict";
import { nextTest } from "@/backend/model/nextTest";
import { analyze } from "@/backend/rag/analyze";
import { proposeTreatment } from "@/backend/rag/treatment";
import { alertsFor, dispatch } from "@/backend/alerts/alert";
import { config } from "@/backend/config";
import { getPatient, listPatients, savePatient } from "@/backend/store/store";
import { withUpdates } from "./updates";

/**
 * Runs on intake and whenever the note changes:
 *   1. extraction/extract  -> features (the record extracted from the note)
 *   2. rescore()           -> probability + drivers from that record plus posted results
 *   3. alerts (in rescore)     -> in-app alert + phone push when risk crosses the threshold upward
 *   4. requestAnalysis (in rescore) -> reasoning + treatment LLM sections -> patient.analysis, only
 *      when shouldRerunLlm, debounced per patient (config.debounceMs), in the background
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

  requestAnalysis(patientId, prev ?? before, after);
  return after;
}

/** The scored record: note features plus posted results (patient_report events are not scored). */
const record = (p: Patient) => JSON.stringify([p.features, p.events.flatMap((e) => (e.update ? [e.update] : []))]);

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

// Debounce state for the LLM step, on globalThis like the store so dev hot reload keeps it.
const g = globalThis as { __analysisTimers?: Map<string, ReturnType<typeof setTimeout>>; __analysisRunning?: Set<string>; __analysisDirty?: Set<string> };
const timers = (g.__analysisTimers ??= new Map());
const running = (g.__analysisRunning ??= new Set());
const dirty = (g.__analysisDirty ??= new Set());

/**
 * Ask for the LLM sections when they are stale: the reasoning panels (analyze), the treatment plan
 * (proposeTreatment) and the next-test counterfactuals (nextTest). Those are several Cohere calls,
 * so the work never blocks the response: it is debounced per patient (config.debounceMs after the
 * last trigger — a burst of posted results becomes one run) and written into patient.analysis,
 * where the UI's polling picks it up. A trigger while a run is in flight marks the patient dirty
 * and the run repeats itself after it lands, so nothing is lost to the stale-write guard below.
 */
export function requestAnalysis(patientId: string, before: Patient, after: Patient): void {
  if (!shouldRerunLlm(before, after)) return;
  if (running.has(patientId)) {
    dirty.add(patientId);
    return;
  }
  schedule(patientId);
}

/** One shared timer per patient: config.debounceMs after the last trigger, then a background run. */
function schedule(patientId: string): void {
  const pending = timers.get(patientId);
  if (pending) clearTimeout(pending);
  timers.set(
    patientId,
    setTimeout(() => {
      timers.delete(patientId);
      void refreshAnalysis(patientId);
    }, config.debounceMs),
  );
}

/**
 * Runs the LLM sections on the patient's latest data and writes patient.analysis. Each piece is
 * independent: one that fails keeps the previous value of its panels rather than blanking them,
 * and a failure of all three leaves the previous analysis untouched. A failure of the model call
 * inside analyze is its own concern: it throws only when every section failed.
 */
async function refreshAnalysis(patientId: string): Promise<void> {
  running.add(patientId);
  try {
    const start = getPatient(patientId);
    if (!start?.features || !start.model) return; // nothing scored yet to reason about
    const [sections, plan, test] = await Promise.allSettled([analyze(start), proposeTreatment(start), nextTest(start)]);
    for (const [name, r] of [["reasoning sections", sections], ["treatment plan", plan], ["next test", test]] as const) {
      if (r.status === "rejected") console.error(`analysis ${patientId}: ${name} failed`, r.reason instanceof Error ? r.reason.message.split("\n")[0] : r.reason);
    }
    if (sections.status === "rejected" && plan.status === "rejected" && test.status === "rejected") return;

    // The record may have moved while the LLM ran. A newer trigger has already scheduled a fresh
    // run, so this one just drops out instead of overwriting with sections about old data.
    const current = getPatient(patientId);
    if (!current || current.features !== start.features || current.events !== start.events) return;
    const prev = current.analysis;
    const fresh = sections.status === "fulfilled" ? sections.value : null;
    const analysis: Analysis = {
      whyMi: fresh?.whyMi ?? prev?.whyMi ?? [],
      whyNotMi: fresh?.whyNotMi ?? prev?.whyNotMi ?? [],
      actions: fresh?.actions ?? prev?.actions ?? [],
      treatment: plan.status === "fulfilled" ? plan.value : prev?.treatment ?? [],
      // null from a fulfilled nextTest means "no pending test the model reads"; a rejection keeps the old one
      nextTest: test.status === "fulfilled" ? test.value : prev?.nextTest ?? null,
      generatedAt: new Date().toISOString(),
    };
    savePatient({ ...current, analysis });
  } catch (e) {
    console.error(`analysis ${patientId} failed`, e);
  } finally {
    running.delete(patientId);
    if (dirty.delete(patientId)) schedule(patientId); // changed while running: run again on the fresh data
  }
}
