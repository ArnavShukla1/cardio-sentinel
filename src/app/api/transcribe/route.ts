// POST /api/transcribe: the tablet's recording -> text, which the patient then checks and corrects before sending.
import { looksUnclear, transcribe } from "@/backend/voice/voice";
import { canSpeak, type TranscribeRequest, type TranscribeResponse } from "@/shared/voice";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as Partial<TranscribeRequest> | null;
  if (typeof body?.audioBase64 !== "string" || typeof body.language !== "string" || !body.audioBase64) {
    return Response.json({ error: "language and audioBase64 are required" }, { status: 400 });
  }
  if (!canSpeak(body.language)) return Response.json({ error: `voice is not offered in ${body.language}` }, { status: 400 });
  try {
    const text = await transcribe(body.audioBase64, body.language, "audio/wav");
    const res: TranscribeResponse = looksUnclear(text, body.language) ? { text: "", unclear: true } : { text };
    return Response.json(res);
  } catch (e) {
    // Includes timeouts. The tablet treats this like an unclear recording: record again or type.
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }
}
