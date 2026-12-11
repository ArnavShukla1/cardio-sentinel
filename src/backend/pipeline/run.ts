import type { Analysis, Patient } from "@/shared/types";
import { extractFeatures } from "@/backend/extraction/extract";
import { predict } from "@/backend/model/predict";
import { nextTest } from "@/backend/model/nextTest";
import { analyze } from "@/backend/rag/analyze";
import { proposeTreatment } from "@/backend/rag/treatment";
import { config } from "@/backend/config";
import { getPatient, savePatient } from "@/backend/store/store";
import { withUpdates } from "./updates";

/**
 * Runs on intake and whenever the note changes:
 *   1. extraction/extract -> features (the record extracted from the note)
 *   2. rescore()          -> probability + drivers from that record plus posted results
 *   3. requestAnalysis()  -> reasoning sections + treatment plan + next-test counterfactuals
 *                            into patient.analysis, only when shouldRerunLlm is true, debounced
 *                            per patient by config.debounceMs. Runs in the background: the
 *                            sections land with the UI's next poll.
 * Threshold alerts are raised where risk changes: the updates route for posted results,
 * patientReport.ts for tablet reports. Writes results back to the store, returns the patient.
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
  const after = await rescore(patientId);
  requestAnalysis(patientId, before, after);
  return after;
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

/** The scored record the LLM sections describe: note features plus posted results (lab/vital/ECG/imaging events). */
const scoredRecord = (p: Patient) => JSON.stringify([p.features, p.events.flatMap((e) => (e.update ? [e.update] : []))]);

/**
 * True when the LLM sections are stale: risk moved by config.rerunRiskDelta, crossed the alert
 * threshold (either way: below it the "why it may not be MI" side matters), the scored record
 * changed, or this is the first score. False when there is nothing to explain yet.
 */
export function shouldRerunLlm(before: Patient, after: Patient): boolean {
  const a = after.model?.probability;
  if (a == null) return false; // nothing scored, nothing to explain
  const b = before.model?.probability;
  if (b == null || scoredRecord(before) !== scoredRecord(after)) return true;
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
