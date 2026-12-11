/**
 * Languages the transcriber (cohere-transcribe-03-2026) handles. Tested live on 2026-12-11: English and French
 * come back word for word. Hindi came back as a loop of unrelated characters, which translation then turned into
 * a wrong symptom ("My head hurts" for chest pressure). So the tablet offers voice only in these languages and
 * typing in all of them, and the server refuses to transcribe anything else.
 */
export const VOICE_LANGUAGES = ["en", "fr"] as const;

/** ISO-639-1 code from what a client sent ("pa-IN" -> "pa"). */
export const isoLanguage = (language: string) => language.trim().toLowerCase().split(/[-_]/)[0];

export const canSpeak = (language: string) => (VOICE_LANGUAGES as readonly string[]).includes(isoLanguage(language));

/**
 * The format recordings are sent in. The transcriber accepts wav, flac, mp3, mpeg, mpga and ogg, but not what
 * browsers record (webm on Chrome, m4a on Safari), so the tablet converts each recording to 16 kHz mono WAV.
 */
export const REPORT_AUDIO_MIME = "audio/wav";
