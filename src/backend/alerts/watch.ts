import type { Alert, Patient } from "@/shared/types";
import { riskLevel } from "@/shared/risk";
import { getPatient } from "@/backend/store/store";
import { holdIMessages, sendIMessage, who } from "./notify";

// One iMessage per new piece of information (a patient's tablet message, a lab or vital), sent only after the model
// has re-scored the patient, and only when the new prediction says so: the MI risk went up, or the Cohere alert
// judge (alerts/judge.ts, which reads the message with the new risk) raised a clinical_concern. A red-flag keyword
// match alone does not text; it is listed when a text goes out. Alerts raised meanwhile go into that one message.

const RISE = 0.01; // at least 1 percentage point, so re-scoring noise (3.4% -> 3.5%) stays quiet
const TIER_RANK = { low: 0, elevated: 1, high: 2 } as const;
const pct = (p: number) => `${(p * 100).toFixed(p < 0.1 || p >= 0.995 ? 1 : 0)}%`; // 3.5%, 23%, 99.8% (never "100%")

function alertLine(a: Alert): string {
  if (a.reason === "threshold") return "⚠️ Now above the high-risk alert threshold";
  return `⚠️ ${a.message.replace(/^Bed \S+ · /, "")}`;
}

export function riskChangeText(p: Patient, cause: string, before: number | null, after: number | null, alerts: Alert[]): string {
  const tier = after != null ? riskLevel(after) : null;
  const risk =
    after == null
      ? null
      : `MI risk ${before != null ? `${pct(before)} → ` : ""}${pct(after)}${tier ? ` (${tier[0].toUpperCase()}${tier.slice(1)})` : ""}${before != null && after > before ? " ↑" : ""}`;
  return [`OneWard · ${who(p)}`, cause, risk, ...alerts.map(alertLine)].filter(Boolean).join("\n");
}

/**
 * Runs an update that re-scores the patient (fn), holding the patient's per-alert iMessages, then, once it is done,
 * sends one summary iMessage if the risk rose (by RISE or into a higher tier) or the alert judge raised a concern.
 * cause describes the update once it has run, e.g. the translated words of a voice message.
 */
export async function watchRisk<T>(patientId: string, cause: (p: Patient) => string, fn: () => Promise<T>): Promise<T> {
  const t0 = Date.now();
  const start = getPatient(patientId);
  const before = start?.model?.probability ?? null;
  const known = new Set(start?.alerts.map((a) => a.id));
  holdIMessages(patientId, true);
  try {
    return await fn();
  } finally {
    holdIMessages(patientId, false);
    const p = getPatient(patientId);
    if (p) {
      const after = p.model?.probability ?? null;
      const raised = p.alerts.filter((a) => !known.has(a.id));
      const rose =
        before != null &&
        after != null &&
        (after - before >= RISE || TIER_RANK[riskLevel(after) ?? "low"] > TIER_RANK[riskLevel(before) ?? "low"]);
      const judged = raised.some((a) => a.reason === "clinical_concern");
      const send = rose || judged;
      console.log(
        `iMessage check for Bed ${p.bed} after re-scoring (${((Date.now() - t0) / 1000).toFixed(1)} s): risk ` +
          `${before != null ? pct(before) : "-"} -> ${after != null ? pct(after) : "-"}, ` +
          `${send ? `texting (${rose ? "risk rose" : "alert judge"})` : "no text (risk did not rise)"}`,
      );
      if (send) void sendIMessage(riskChangeText(p, cause(p), before, after, raised));
    }
  }
}

const LANGUAGE_NAMES: Record<string, string> = { en: "English", fr: "French", hi: "Hindi", pa: "Punjabi" };

/** The cause line for a tablet report: what the patient said, in English. */
export function reportCause(p: Patient, reportId: string): string {
  const r = p.reports.find((x) => x.id === reportId);
  if (!r) return "New patient message";
  const kind = r.hasAudio ? "voice message" : "message";
  const lang = r.language !== "en" ? ` (${LANGUAGE_NAMES[r.language] ?? r.language})` : "";
  return `Patient ${kind}${lang}${r.englishText ? `: "${r.englishText}"` : ""}`;
}
