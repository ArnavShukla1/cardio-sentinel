import { getPatient } from "@/backend/store/store";
import { messageAudio } from "@/backend/messages/messages";

/** The clinician's original recording, for the patient to play on the tablet. */
export async function GET(_req: Request, ctx: RouteContext<"/api/patients/[id]/messages/[messageId]/audio">) {
  const { id, messageId } = await ctx.params;
  const clip = getPatient(id)?.messages?.some((m) => m.id === messageId) ? messageAudio(messageId) : undefined;
  if (!clip) return Response.json({ error: "no recording for this message" }, { status: 404 });
  return new Response(Buffer.from(clip.base64, "base64"), { headers: { "Content-Type": clip.mimeType, "Cache-Control": "private, max-age=3600" } });
}
