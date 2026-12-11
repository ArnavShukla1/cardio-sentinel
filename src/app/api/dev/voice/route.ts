// Dev-only: try transcription and translation in any language from /dev/voice. Not served in production builds.
import { transcribe, translate } from "@/backend/voice/voice";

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
      return Response.json({ heard, english, transcribeMs: tMid - t0, translateMs: Date.now() - tMid });
    }
    const translated = await translate(body.text ?? "", body.language, body.to ?? "en");
    return Response.json({ translated, translateMs: Date.now() - t0 });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }
}
