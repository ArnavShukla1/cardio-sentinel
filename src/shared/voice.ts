/**
 * Languages patients can speak in on the tablet (cohere-transcribe-03-2026). Tested live on 2026-12-11: English
 * and French came back word for word; a synthetic Hindi voice came back as unrelated characters. So every
 * transcript is shown to the patient ("Is this what you said?") to correct before it is sent, and the server
 * flags transcripts that are plainly junk (wrong script, a repeating loop) as unclear instead of passing them on.
 */
export const VOICE_LANGUAGES = ["en", "fr", "hi", "pa"] as const;

/** ISO-639-1 code from what a client sent ("pa-IN" -> "pa"). */
export const isoLanguage = (language: string) => language.trim().toLowerCase().split(/[-_]/)[0];

export const canSpeak = (language: string) => (VOICE_LANGUAGES as readonly string[]).includes(isoLanguage(language));

/** POST /api/transcribe: the tablet's recording -> text the patient then checks. */
export interface TranscribeRequest {
  language: string;
  audioBase64: string; // REPORT_AUDIO_MIME, base64 without the data: prefix
}
export type TranscribeResponse = { text: string; unclear?: false } | { text: ""; unclear: true };

/**
 * The format recordings are sent in. The transcriber accepts wav, flac, mp3, mpeg, mpga and ogg, but not what
 * browsers record (webm on Chrome, m4a on Safari), so the tablet converts each recording to 16 kHz mono WAV.
 */
export const REPORT_AUDIO_MIME = "audio/wav";
