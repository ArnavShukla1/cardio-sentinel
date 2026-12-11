import type { Alert } from "@/shared/types";

/**
 * Real phone push for the demo, through ntfy.sh (free, no account): install the ntfy app on the nurse's phone
 * and subscribe to NTFY_TOPIC. Unset NTFY_TOPIC and this does nothing; the in-app toast still shows.
 * ntfy topics are public, so use a long random topic name, and the push carries only the bed and the action,
 * never clinical details (those stay in the app behind the link).
 */
export async function notifyPhone(alert: Alert, bed?: string): Promise<boolean> {
  const topic = process.env.NTFY_TOPIC;
  if (!topic) return false;
  const bedLabel = bed ?? alert.message.match(/^Bed (\S+)/)?.[1] ?? "";
  const body =
    alert.reason === "red_flag"
      ? `Bed ${bedLabel}: patient reported red-flag symptoms. Assess now.`
      : `Bed ${bedLabel}: heart attack risk is now high. Review in Cardio Sentinel.`;
  return pushToPhone({ title: "Cardio Sentinel - Nurse alert", body, patientId: alert.patientId, priority: "high", tags: "rotating_light" });
}

/**
 * One push to the nurse's phone through ntfy (see notifyPhone). Same privacy rule: the body names the bed and
 * the action only. Keep the title ASCII: it travels as an HTTP header, and a non-ASCII character arrives garbled. Returns false when NTFY_TOPIC is unset or the push fails; never throws.
 */
export async function pushToPhone(push: { title: string; body: string; patientId: string; priority: "default" | "high" | "urgent"; tags: string }): Promise<boolean> {
  const topic = process.env.NTFY_TOPIC;
  if (!topic) return false;
  const appUrl = process.env.APP_URL ?? "http://localhost:3000";
  try {
    const res = await fetch(`${process.env.NTFY_SERVER ?? "https://ntfy.sh"}/${encodeURIComponent(topic)}`, {
      method: "POST",
      body: push.body,
      headers: { Title: push.title, Priority: push.priority, Tags: push.tags, Click: `${appUrl}/patients/${push.patientId}` },
      signal: AbortSignal.timeout(4000),
    });
    return res.ok;
  } catch (e) {
    console.error("phone push failed", e);
    return false;
  }
}
