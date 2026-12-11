import { execFile } from "node:child_process";
import type { Alert, Patient } from "@/shared/types";
import { getPatient } from "@/backend/store/store";

/** "Bed 5A · Harjit Gill", the first line of every iMessage. */
export const who = (p: Pick<Patient, "bed" | "name">) => `Bed ${p.bed}${p.name ? ` · ${p.name}` : ""}`;

// Patients being re-scored inside watchRisk (alerts/watch.ts): their alerts are folded into its one summary
// iMessage instead of each sending its own. A count, in case two updates for one patient overlap.
const g = globalThis as { __imessageQuiet?: Map<string, number> };
const quiet = (g.__imessageQuiet ??= new Map());
export const holdIMessages = (patientId: string, on: boolean) => quiet.set(patientId, Math.max(0, (quiet.get(patientId) ?? 0) + (on ? 1 : -1)));
const isHeld = (patientId: string) => (quiet.get(patientId) ?? 0) > 0;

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
      : `Bed ${bedLabel}: heart attack risk is now high. Review in OneWard.`;
  const p = getPatient(alert.patientId);
  return pushToPhone({
    title: "OneWard - Nurse alert",
    body,
    patientId: alert.patientId,
    priority: "high",
    tags: "rotating_light",
    imessage: isHeld(alert.patientId) ? null : `OneWard alert · ${p ? who(p) : `Bed ${bedLabel}`}\n${alert.message.replace(/^Bed \S+ · /, "")}`,
  });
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
  imessage?: string | null; // the iMessage text (it is not public like ntfy, so it may say more); null = none
}): Promise<boolean> {
  const appUrl = process.env.APP_URL ?? "http://localhost:3000";
  const link = `${appUrl}${push.path ?? `/patients/${push.patientId}`}`;
  // No link in the text: it points at this machine's localhost, which a phone cannot open
  if (push.imessage !== null) void sendIMessage(push.imessage ?? `${push.title.replace("OneWard - ", "OneWard: ")}\n${push.body}`);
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
 * Demo only: every clinician and nurse notification as an iMessage, sent by the Messages app on the Mac running the server, to
 * IMESSAGE_TO: one or more phone numbers or Apple IDs, comma-separated (keep it in .env.local, never in the repo). Needs macOS, Messages
 * signed in to iMessage, and the one-time "allow Terminal to control Messages" prompt. Unset: does nothing.
 * The text goes to osascript as an argument, never into the script, so it cannot inject AppleScript.
 * The texts name the (synthetic) patient and the finding. With real patients this would need a channel approved
 * for health information; iMessage is not one.
 */
const IMESSAGE_SCRIPT = [
  "on run argv",
  'tell application "Messages"',
  "set svc to 1st account whose service type = iMessage",
  "send (item 1 of argv) to participant (item 2 of argv) of svc",
  "end tell",
  "end run",
];

let warnedOff = false;

export async function sendIMessage(text: string): Promise<boolean> {
  // IMESSAGE_DRY_RUN=1 prints what would be sent instead, for testing without texting anyone
  if (process.env.IMESSAGE_DRY_RUN === "1") {
    console.log(`[iMessage dry run]\n${text}\n[/iMessage]`);
    return true;
  }
  const to = (process.env.IMESSAGE_TO ?? "").split(",").map((t) => t.trim()).filter(Boolean);
  if (!to.length || process.platform !== "darwin") {
    if (!warnedOff) console.log(`iMessage off: ${to.length ? "only works on macOS" : "IMESSAGE_TO is not set (add it to .env.local and restart the server)"}`);
    warnedOff = true;
    return false;
  }
  const sent = await Promise.all(
    to.map(
      (recipient, i) =>
        new Promise<boolean>((resolve) => {
          execFile("osascript", [...IMESSAGE_SCRIPT.flatMap((l) => ["-e", l]), text, recipient], { timeout: 15_000 }, (err, _out, stderr) => {
            // Log the position, never the number
            if (err) console.error(`iMessage to recipient ${i + 1} failed (are they on iMessage? Messages signed in and allowed under Privacy & Security > Automation?)`, stderr || err.message);
            else console.log(`iMessage sent to recipient ${i + 1}`);
            resolve(!err);
          });
        }),
    ),
  );
  return sent.every(Boolean);
}
