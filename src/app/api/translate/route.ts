import { z } from "zod";
import { VOICE_LANGUAGES } from "@/shared/voice";
import { translate } from "@/backend/voice/voice";

const TranslateRequest = z.object({ text: z.string().trim().min(1).max(4000), to: z.enum(VOICE_LANGUAGES) });

/** English text into one of the voice languages (Cohere), so a clinician can read a patient's note in their own language. */
export async function POST(req: Request) {
  const body = TranslateRequest.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: `body must be { text, to: ${VOICE_LANGUAGES.join(" | ")} }` }, { status: 400 });
  try {
    return Response.json({ text: await translate(body.data.text, "en", body.data.to) });
  } catch (e) {
    console.error("translate failed", e);
    return Response.json({ error: "translation unavailable" }, { status: 502 });
  }
}
