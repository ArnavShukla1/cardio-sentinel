// Dev-only: try transcription and translation in any language from /dev/voice. Not served in production builds.
import { appendFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { looksUnclear, transcribe, translate } from "@/backend/voice/voice";

// Every attempt is saved to voice-tests/ (gitignored) so it can be reviewed and re-run later:
// <time>-<lang>.wav plus one line per attempt in voice-tests/log.jsonl
const DIR = path.join(process.cwd(), "voice-tests");
async function save(entry: Record<string, unknown>, audioBase64?: string) {
  await mkdir(DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const file = audioBase64 ? `${stamp}-${entry.language}.wav` : undefined;
  if (file) await writeFile(path.join(DIR, file), Buffer.from(audioBase64!, "base64"));
  await appendFile(path.join(DIR, "log.jsonl"), JSON.stringify({ at: new Date().toISOString(), file, ...entry }) + "\n");
}

interface Body {
  language: string;
  audioBase64?: string; // 16 kHz WAV from the page
  text?: string; // or text to translate
  to?: string;
}

export async function POST(req: Request) {
  if (process.env.NODE_ENV === "production") return Response.json({ error: "not found" }, { status: 404 });
  const body = (await req.json()) as Body;
  const t0 = Date.now();
  try {
    if (body.audioBase64) {
      const heard = await transcribe(body.audioBase64, body.language, "audio/wav", { anyLanguage: true });
      const tMid = Date.now();
      // A failed transcription can be a long loop of junk: translate only the start of it
      const english = await translate(heard.slice(0, 600), body.language, "en");
      const result = { heard, english, unclear: looksUnclear(heard, body.language), transcribeMs: tMid - t0, translateMs: Date.now() - tMid };
      await save({ language: body.language, kind: "speech", ...result }, body.audioBase64);
      return Response.json(result);
    }
    const translated = await translate(body.text ?? "", body.language, body.to ?? "en");
    await save({ language: body.to ?? "en", kind: "translate", from: body.language, text: body.text, translated });
    return Response.json({ translated, translateMs: Date.now() - t0 });
  } catch (e) {
    await save({ language: body.language, kind: "error", error: e instanceof Error ? e.message : String(e) }, body.audioBase64).catch(() => {});
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }
}
