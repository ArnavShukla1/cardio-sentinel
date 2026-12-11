import { z } from "zod";
import type { CareTeamMessage, Patient } from "@/shared/types";
import { getPatient, savePatient } from "@/backend/store/store";
import { transcribe, translate } from "@/backend/voice/voice";
import { VOICE_LANGUAGES } from "@/shared/voice";

// D4: a clinician's note to the patient's tablet. The clinician speaks or types English; the patient reads it
// (and can play the original recording) in their own language. Cohere for both steps: clinicians speak English,
// which cohere-transcribe handles, and north-small-translate handles English -> fr/hi/pa.

export const MessageRequest = z
  .object({
    from: z.string().trim().min(1).max(60).optional(),
    text: z.string().max(2000).optional(),
    audioBase64: z.string().max(8_000_000).optional(),
    audioMimeType: z.string().max(60).optional(),
    language: z.enum(VOICE_LANGUAGES).optional(), // the clinician's choice; else the patient's check-in language
  })
  .refine((m) => m.text?.trim() || m.audioBase64, "send text or a recording");
export type MessageRequest = z.infer<typeof MessageRequest>;

// Recordings live outside the patient so polling GET /api/patients never downloads audio. In memory, like the store.
const g = globalThis as { __messageAudio?: Map<string, { base64: string; mimeType: string }> };
const audio = (g.__messageAudio ??= new Map());
export const messageAudio = (messageId: string) => audio.get(messageId);

/** Transcribe (if a recording), translate into the patient's language, and add to the patient's messages. */
export async function sendMessage(patientId: string, req: MessageRequest): Promise<CareTeamMessage> {
  const patient = getPatient(patientId);
  if (!patient) throw new MessageError(404, "patient not found");
  const english = req.text?.trim() || (req.audioBase64 ? await transcribe(req.audioBase64, "en", req.audioMimeType ?? "audio/wav") : "");
  if (!english) throw new MessageError(422, "could not make out the recording; type the message instead");
  const language = req.language ?? patient.language ?? "en";
  const message: CareTeamMessage = {
    id: crypto.randomUUID(),
    from: req.from ?? "Your care team",
    originalText: english,
    language,
    translatedText: await translate(english, "en", language),
    hasAudio: Boolean(req.audioBase64),
    sentAt: new Date().toISOString(),
    readAt: null,
  };
  if (req.audioBase64) audio.set(message.id, { base64: req.audioBase64, mimeType: (req.audioMimeType ?? "audio/wav").split(";")[0] });
  const current = getPatient(patientId) ?? patient; // the patient may have changed during the Cohere calls
  savePatient({ ...current, messages: [...(current.messages ?? []), message] });
  return message;
}

/** The tablet opened the message. Idempotent: the first read time is kept. */
export function markRead(patientId: string, messageId: string): CareTeamMessage | null {
  const patient = getPatient(patientId);
  const message = patient?.messages?.find((m) => m.id === messageId);
  if (!patient || !message) return null;
  if (message.readAt) return message;
  const read = { ...message, readAt: new Date().toISOString() };
  savePatient({ ...patient, messages: patient.messages!.map((m) => (m.id === messageId ? read : m)) } satisfies Patient);
  return read;
}

export class MessageError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}
