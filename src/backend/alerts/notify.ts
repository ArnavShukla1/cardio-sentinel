import { execFile } from "node:child_process";
import type { Alert } from "@/shared/types";

/**
 * Real phone push for the demo, through ntfy.sh (free, no account): install the ntfy app on the nurse's phone
 * and subscribe to NTFY_TOPIC. Unset NTFY_TOPIC and this does nothing; the in-app toast still shows.
 * ntfy topics are public, so use a long random topic name, and the push carries only the bed and the action,
 * never clinical details (those stay in the app behind the link).
 */
export async function notifyPhone(alert: Alert, bed?: string): Promise<boolean> {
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
export async function pushToPhone(push: {
  title: string;
  body: string;
  patientId: string;
  priority: "default" | "high" | "urgent";
  tags: string;
  path?: string; // where the push opens; default the patient's page
}): Promise<boolean> {
  const appUrl = process.env.APP_URL ?? "http://localhost:3000";
  const link = `${appUrl}${push.path ?? `/patients/${push.patientId}`}`;
  void sendIMessage(`${push.title.replace("Cardio Sentinel - ", "Cardio Sentinel: ")}\n${push.body}\n${link}`);
  const topic = process.env.NTFY_TOPIC;
  if (!topic) return false;
  try {
    const res = await fetch(`${process.env.NTFY_SERVER ?? "https://ntfy.sh"}/${encodeURIComponent(topic)}`, {
      method: "POST",
      body: push.body,
      headers: { Title: push.title, Priority: push.priority, Tags: push.tags, Click: link },
      signal: AbortSignal.timeout(4000),
    });
    return res.ok;
  } catch (e) {
    console.error("phone push failed", e);
    return false;
  }
}

/**
 * Demo only: the same push as an iMessage, sent by the Messages app on the Mac running the server, to
 * IMESSAGE_TO (a phone number or Apple ID; keep it in .env.local, never in the repo). Needs macOS, Messages
 * signed in to iMessage, and the one-time "allow Terminal to control Messages" prompt. Unset: does nothing.
 * The text goes to osascript as an argument, never into the script, so it cannot inject AppleScript.
 */
const IMESSAGE_SCRIPT = [
  "on run argv",
  'tell application "Messages"',
  "set svc to 1st account whose service type = iMessage",
  "send (item 1 of argv) to participant (item 2 of argv) of svc",
  "end tell",
  "end run",
];

export function sendIMessage(text: string): Promise<boolean> {
  const to = process.env.IMESSAGE_TO;
  if (!to || process.platform !== "darwin") return Promise.resolve(false);
  return new Promise((resolve) => {
    execFile("osascript", [...IMESSAGE_SCRIPT.flatMap((l) => ["-e", l]), text, to], { timeout: 10_000 }, (err) => {
      if (err) console.error("iMessage failed (is Messages signed in, and allowed in Privacy & Security > Automation?)", err.message);
      resolve(!err);
    });
  });
}
