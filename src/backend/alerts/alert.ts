import type { Alert, Patient } from "@/shared/types";
import { ALERT_THRESHOLD } from "@/shared/risk";
import { getPatient, listPatients, savePatient } from "@/backend/store/store";
import { notifyPhone } from "./notify";
import { redFlagsIn } from "./redFlag";

const pct = (p: number) => `${Math.round(p * 100)}%`;

/** True only on an upward crossing: previous score below the threshold, new score at or above it. */
export function crossedUp(previous: number | null | undefined, next: number | null | undefined): boolean {
  return previous != null && next != null && previous < ALERT_THRESHOLD && next >= ALERT_THRESHOLD;
}

/**
 * Create an in-app alert (shown as a toast, pinned until acknowledged) with bed, risk, top driver and suggested next test.
 * `detail` is the triggering text for a red-flag alert. The caller stores the alert on the patient.
 */
export function createAlert(patient: Patient, reason: Alert["reason"], detail?: string): Alert {
  const parts = [`Bed ${patient.bed}`];
  if (reason === "red_flag") {
    parts.push(`Red flag reported: ${detail ?? "see patient report"}`, "Assess at bedside now");
  } else if (reason === "clinical_concern") {
    const p = patient.model?.probability;
    parts.push(`Patient report: ${detail ?? "see patient report"}`);
    if (p != null) parts.push(`MI risk ${pct(p)}`);
  } else {
    const p = patient.model?.probability;
    if (p != null) parts.push(`MI risk ${pct(p)} (high)`);
    const top = patient.model?.topDrivers.find((d) => d.shap > 0);
    if (top) parts.push(top.value == null ? top.feature : `${top.feature}: ${top.value}`);
    const next = patient.analysis?.nextTest?.test;
    if (next) parts.push(`Next: ${next}`);
  }
  return {
    id: `al_${patient.id}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    patientId: patient.id,
    reason,
    message: parts.join(" · "),
    sentAt: new Date().toISOString(),
    acknowledgedAt: null,
  };
}

/**
 * The alerts a pipeline run should raise, given the patient before and after it.
 * - threshold: risk crossed ALERT_THRESHOLD upward, and no threshold alert is still unacknowledged
 * - red_flag: `reportText` (a new patient report, in English) contains a red flag. Call this as soon as the
 *   report arrives, before scoring, so the nurse is not kept waiting on the model or the LLM.
 * Returns new alerts; the caller appends them to `after.alerts`, saves, and calls dispatch().
 */
export function alertsFor(before: Patient | null, after: Patient, reportText?: string): Alert[] {
  const out: Alert[] = [];
  if (reportText) {
    const flags = redFlagsIn(reportText);
    if (flags.length) out.push(createAlert(after, "red_flag", flags.join(", ")));
  }
  const prev = before?.model?.probability ?? 0;
  const pending = after.alerts.some((a) => a.reason === "threshold" && !a.acknowledgedAt);
  if (crossedUp(prev, after.model?.probability) && !pending) out.push(createAlert(after, "threshold"));
  return out;
}

/** Push each alert to the demo phone (if NTFY_TOPIC is set). Never throws; the in-app toast is the fallback. */
export function dispatch(alerts: Alert[]): void {
  for (const a of alerts) void notifyPhone(a);
}

/** Store helper for the pipeline: append the alerts to the patient, save, and dispatch them. */
export function raise(patientId: string, alerts: Alert[]): Patient | undefined {
  const p = getPatient(patientId);
  if (!p || !alerts.length) return p;
  const updated = { ...p, alerts: [...p.alerts, ...alerts] };
  savePatient(updated);
  dispatch(alerts);
  return updated;
}

/** Mark an alert acknowledged. Returns the updated alert, or null when no patient has that alert id. */
export function acknowledgeAlert(alertId: string): Alert | null {
  for (const p of listPatients()) {
    const i = p.alerts.findIndex((a) => a.id === alertId);
    if (i === -1) continue;
    const alert = p.alerts[i].acknowledgedAt ? p.alerts[i] : { ...p.alerts[i], acknowledgedAt: new Date().toISOString() };
    const alerts = [...p.alerts];
    alerts[i] = alert;
    savePatient({ ...p, alerts });
    return alert;
  }
  return null;
}
