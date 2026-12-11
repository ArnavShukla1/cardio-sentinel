// Usage: npx tsx --env-file=.env.local scripts/voice-check.ts <audio file> <language> [mimeType]
// Live check of transcription + translation with a real recording.
import { readFileSync } from "node:fs";
import { patientWords, translate } from "@/backend/voice/voice";

const [file, language = "en", mime] = process.argv.slice(2);
const guess = file.endsWith(".m4a") ? "audio/mp4" : file.endsWith(".wav") ? "audio/wav" : file.endsWith(".ogg") ? "audio/ogg" : "audio/webm";
(async () => {
  const t0 = Date.now();
  const words = await patientWords({ audioBase64: readFileSync(file).toString("base64"), audioMimeType: mime ?? guess }, language);
  console.log(`[${language}, ${mime ?? guess}] ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  console.log(`  heard:   ${words.originalText}`);
  console.log(`  english: ${words.englishText}`);
  if (language !== "en") console.log(`  back:    ${await translate("Your care team has received your update.", "en", language)}`);
})().catch((e) => {
  console.error("FAILED:", e.statusCode ?? "", e.body ? JSON.stringify(e.body) : e.message);
  process.exit(1);
});
