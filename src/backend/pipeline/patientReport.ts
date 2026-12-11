import { z } from "zod";
import type { Patient, PatientReport, TimelineEvent } from "@/shared/types";
import { bodyMapToNote, isBodyRegion } from "@/shared/bodyMap";
import { getPatient, savePatient } from "@/backend/store/store";
import { patientWords } from "@/backend/voice/voice";
import { alertsFor, createAlert, raise } from "@/backend/alerts/alert";
import { judgeReport } from "@/backend/alerts/judge";
import { co, responseText, withBackoff } from "@/backend/cohere/client";
import { config } from "@/backend/config";
import { rescore } from "./run";

/** The patient_report branch of UpdateRequest (shared/types.ts), validated. */
export const PatientReportUpdate = z
  .object({
    type: z.literal("patient_report"),
    language: z.string().min(2).max(10),
    text: z.string().max(4000).optional(),
    audioBase64: z.string().max(8_000_000).optional(), // 60 s of 16 kHz WAV is about 2.6 MB of base64
    audioMimeType: z.string().max(60).optional(),
    bodyMap: z.array(z.string()).max(30),
  })
  .refine((r) => r.text?.trim() || r.audioBase64 || r.bodyMap.some(isBodyRegion), "the report is empty");
export type PatientReportUpdate = z.infer<typeof PatientReportUpdate>;

const LANGUAGE_NAMES: Record<string, string> = { en: "English", fr: "French", hi: "Hindi", pa: "Punjabi" };

// The patient's recordings, for the clinician to listen to. Outside the patient (polling never downloads audio), in
// memory like the store.
const g = globalThis as { __reportAudio?: Map<string, { base64: string; mimeType: string }> };
const audio = (g.__reportAudio ??= new Map());
export const reportAudio = (reportId: string) => audio.get(reportId);

/**
 * The line appended to the note, so the note stays the full story for the clinician and the LLM sections.
 * English; the original language is kept on the report.
 */
export function reportNoteLine(report: PatientReport): string {
  const time = new Date(report.submittedAt).toLocaleTimeString("en-CA", { hour: "2-digit", minute: "2-digit", hour12: false });
  const via = report.language === "en" ? "" : `, translated from ${LANGUAGE_NAMES[report.language] ?? report.language}`;
  const words = report.englishText ? ` "${report.englishText}"` : "";
  const body = bodyMapToNote(report.bodyMap);
  return `[${time} patient report from the bedside tablet${via}]${words}${body ? ` ${body}` : ""}`;
}

/**
 * Saves a tablet report as received, before any Cohere call, so the tablet can confirm at once. The English text
 * is empty until processPatientReport fills it in.
 */
export function acceptPatientReport(patientId: string, update: PatientReportUpdate): { patient: Patient; report: PatientReport } {
  const current = getPatient(patientId);
  if (!current) throw new Error(`patient ${patientId} not found`);
  const report: PatientReport = {
    id: crypto.randomUUID(),
    language: update.language.toLowerCase().split(/[-_]/)[0],
    originalText: update.text?.trim() ?? "",
    englishText: "",
    bodyMap: [...new Set(update.bodyMap.filter(isBodyRegion))],
    submittedAt: new Date().toISOString(),
    hasAudio: Boolean(update.audioBase64),
    riskBefore: current.model?.probability ?? null,
  };
  if (update.audioBase64) audio.set(report.id, { base64: update.audioBase64, mimeType: (update.audioMimeType ?? "audio/wav").split(";")[0] });
  // The latest check-in's language is the one the care team's messages are translated into (D4)
  const patient = { ...current, language: report.language, reports: [...current.reports, report] };
  savePatient(patient);
  return { patient, report };
}

/**
 * Everything after the tablet has its answer: transcribe if needed, translate to English, add the timeline event
 * and the note line, raise a red-flag alert straight away if the words call for one, then add the reported
 * symptoms to the record and re-score (rescore raises a threshold alert if risk crossed upward).
 */
export async function processPatientReport(patientId: string, reportId: string, update: PatientReportUpdate): Promise<void> {
  const accepted = getPatient(patientId)?.reports.find((r) => r.id === reportId);
  if (!accepted) return;
  const { originalText, englishText } = await patientWords(update, accepted.language);
  const report: PatientReport = { ...accepted, originalText, englishText };

  const current = getPatient(patientId);
  if (!current) return;
  const before = current; // the record before this report, for rescore's LLM re-run check
  const event: TimelineEvent = {
    id: crypto.randomUUID(),
    kind: "patient_report",
    label: "Patient report",
    value: [englishText, bodyMapToNote(report.bodyMap)].filter(Boolean).join(" ") || "(empty)",
    availableAt: report.submittedAt,
  };
  savePatient({
    ...current,
    reports: current.reports.map((r) => (r.id === reportId ? report : r)),
    events: [...current.events, event],
    note: `${current.note.trimEnd()}\n\n${reportNoteLine(report)}`,
  });
  // Red flags come from the patient's own words, so they alert now, before any re-scoring
  const redFlags = alertsFor(null, { ...current, model: null }, englishText).filter((a) => a.reason === "red_flag");
  raise(patientId, redFlags);
  if (before.features) await rescoreAfterReport(patientId, report, before);
  if (!redFlags.length) await judgeAfterReport(patientId, report);
}

/**
 * After the fixed rules (red-flag words, risk threshold) have run: the LLM judge reads the report with the risk and the
 * reasoning and may add a clinical_concern alert. Skipped when the patient already has an unacknowledged alert, so
 * the team isn't paged twice for one report. Never throws.
 */
async function judgeAfterReport(patientId: string, report: PatientReport): Promise<void> {
  const p = getPatient(patientId);
  if (!p || p.alerts.some((a) => !a.acknowledgedAt)) return;
  try {
    const reason = await judgeReport(p, report);
    if (reason) raise(patientId, [createAlert(getPatient(patientId) ?? p, "clinical_concern", reason)]);
  } catch (e) {
    console.error(`alert judge for ${patientId} failed (fixed alert rules still ran):`, (e as Error).message);
  }
}

const SYMPTOMS = `A hospital patient sent this message from their bedside tablet. Write one short English sentence
listing only the symptoms they say they have now, in plain words (for example "Heavy chest pressure spreading to the
left arm, sweating."). Leave out anything they deny or say has gone. Reply with exactly NONE if they report no symptoms.`;

/** The symptoms a report adds, as a sentence for complaint_text, or "" when it adds none. */
export async function reportedSymptoms(report: PatientReport): Promise<string> {
  const words = [report.englishText, bodyMapToNote(report.bodyMap)].filter(Boolean).join(" ");
  if (!words) return "";
  const res = await withBackoff(() =>
    co.chat(
      { model: config.chatModel, temperature: 0, messages: [{ role: "system", content: SYMPTOMS }, { role: "user", content: words }] },
      { timeoutInSeconds: 30 },
    ),
  );
  const sentence = responseText(res.message.content).trim();
  return /^none\.?$/i.test(sentence) ? "" : sentence;
}

/**
 * After a report: add the symptoms it reports to the record and re-score (rescore raises any threshold alert).
 * Only complaint_text changes. The note is not re-extracted: a tablet report only ever adds symptoms, and re-extracting the whole note let Cohere drop lab times (in testing a troponin lost its time and
 * the score fell from 96% to 31%). Symptoms only, never denials: the model's symptom words ignore negation.
 */
async function rescoreAfterReport(patientId: string, report: PatientReport, before: Patient): Promise<void> {
  const symptoms = await reportedSymptoms(report);
  const current = getPatient(patientId);
  if (!current?.features) return;
  if (symptoms) {
    const complaint = `${current.features.complaint_text.trim()} Patient reports: ${symptoms}`.trim();
    savePatient({ ...current, features: { ...current.features, complaint_text: complaint } });
  }
  const scored = await rescore(patientId, before);
  const latest = getPatient(patientId);
  if (latest) {
    const riskAfter = scored?.model?.probability ?? latest.model?.probability ?? null;
    savePatient({ ...latest, reports: latest.reports.map((r) => (r.id === report.id ? { ...r, riskAfter } : r)) });
  }
}
