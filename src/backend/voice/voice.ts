import { config } from "@/backend/config";
import { co, responseText, withBackoff } from "@/backend/cohere/client";
import { canSpeak, isoLanguage, VOICE_LANGUAGES } from "@/shared/voice";

// Per the hackathon handbook: speech-to-text with cohere-transcribe-03-2026 through co.audio.transcriptions.create,
// translation with north-small-translate-1.0 through co.chat. Both wrapped in the 429 backoff.

const LANGUAGE_NAMES: Record<string, string> = { en: "English", fr: "French", hi: "Hindi", pa: "Punjabi" };
// What cohere-transcribe accepts (tested live): flac, mp3, mpeg, mpga, ogg, wav. NOT webm (Chrome's MediaRecorder)
// or m4a (Safari's), which is why the tablet converts each recording to 16 kHz mono WAV before sending.
const EXTENSIONS: Record<string, string> = {
  "audio/wav": "wav", "audio/x-wav": "wav", "audio/wave": "wav", "audio/flac": "flac", "audio/x-flac": "flac",
  "audio/mpeg": "mp3", "audio/mp3": "mp3", "audio/ogg": "ogg",
};


/**
 * Speech to text with config.transcribeModel. `audioBase64` is the recording without the data: prefix;
 * `mimeType` is what the browser recorded (Chrome: audio/webm;codecs=opus, Safari: audio/mp4).
 * Returns the transcript in the spoken language.
 */
export async function transcribe(
  audioBase64: string,
  language: string,
  mimeType = "audio/wav",
  opts: { anyLanguage?: boolean } = {}, // only the dev test page (/dev/voice) sets this, to try other languages
): Promise<string> {
  // Other languages come back as confident nonsense (see shared/voice.ts), so refuse rather than guess.
  if (!opts.anyLanguage && !canSpeak(language)) throw new Error(`transcribe: ${language} is not supported (voice works in ${VOICE_LANGUAGES.join(", ")})`);
  const type = mimeType.split(";")[0].trim().toLowerCase();
  const ext = EXTENSIONS[type];
  if (!ext) throw new Error(`transcribe: ${type} is not supported (send wav, flac, mp3 or ogg; the tablet sends wav)`);
  const data = Buffer.from(audioBase64, "base64");
  if (data.length === 0) throw new Error("transcribe: empty audio");
  // The SDK only uploads correctly from a File: a Buffer, a path or {data, filename} all get "'file' is not supported".
  const file = new File([data], `report.${ext}`, { type });
  const res = await withBackoff(() =>
    co.audio.transcriptions.create(
      file,
      { model: config.transcribeModel, language: isoLanguage(language), temperature: 0 },
      { timeoutInSeconds: 30, maxRetries: 0 }, // a failed transcription can loop for over a minute
    ),
  );
  return res.text.trim();
}

/**
 * Translate with config.translateModel. Used both ways: patient -> English for the care team, and English ->
 * the patient's language. Same language in and out returns the text unchanged, with no API call.
 */
export async function translate(text: string, from: string, to: string): Promise<string> {
  const src = isoLanguage(from);
  const dst = isoLanguage(to);
  if (!text.trim() || src === dst) return text;
  const res = await withBackoff(() =>
    co.chat({
      model: config.translateModel,
      temperature: 0,
      // A plain "Translate from X to Y" message. With a system prompt this model sometimes translates the
      // instructions instead of the text (seen live, at temperature 0); this form was right in every test.
      messages: [{ role: "user", content: `Translate from ${LANGUAGE_NAMES[src] ?? src} to ${LANGUAGE_NAMES[dst] ?? dst}:\n\n${text}` }],
    }),
  );
  return responseText(res.message.content).trim();
}

/** A patient's report as the care team reads it: original words, English, and the language they came in. */
export async function patientWords(
  input: { text?: string; audioBase64?: string; audioMimeType?: string },
  language: string,
): Promise<{ originalText: string; englishText: string }> {
  // With voice, the tablet sends the transcript the patient confirmed as text: transcribe only when there is none
  const typed = input.text?.trim() ?? "";
  const spoken = !typed && input.audioBase64 ? await transcribe(input.audioBase64, language, input.audioMimeType) : "";
  const originalText = typed || spoken;
  return { originalText, englishText: originalText ? await translate(originalText, language, "en") : "" };
}

const SCRIPTS: Record<string, RegExp> = { hi: /[\u0900-\u097F]/u, pa: /[\u0A00-\u0A7F]/u };
const LATIN = /[A-Za-z\u00C0-\u024F]/u;

/**
 * True when a transcript is plainly not what the patient said: mostly letters from another script (Hindi came
 * back as Chinese characters in testing, and as English-sounding guesses with a real voice), or one word
 * repeating (the same failure loops).
 */
export function looksUnclear(text: string, language: string): boolean {
  const letters = [...text].filter((c) => /\p{L}/u.test(c));
  if (letters.length === 0) return true;
  const script = SCRIPTS[isoLanguage(language)];
  // Hindi and Punjabi must come back in their own script: with a real voice the transcriber returns
  // English-sounding guesses ("Meh, both sick, feel corahou."), which look like romanized text but are not
  const expected = letters.filter((c) => (script ? script.test(c) : LATIN.test(c))).length;
  if (expected / letters.length < 0.6) return true;
  // A loop repeats a word or phrase, so very few of its words are distinct
  const words = text.toLowerCase().replace(/[^\p{L}\p{M}\s]/gu, " ").split(/\s+/).filter(Boolean);
  return words.length >= 8 && new Set(words).size / words.length < 0.35;
}
