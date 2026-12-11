import { getPatient } from "@/backend/store/store";
import { MessageError, MessageRequest, sendMessage } from "@/backend/messages/messages";

/** The care team's messages to this patient, newest last. For the tablet inbox (D5). */
export async function GET(_req: Request, ctx: RouteContext<"/api/patients/[id]/messages">) {
  const { id } = await ctx.params;
  const patient = getPatient(id);
  if (!patient) return Response.json({ error: "patient not found" }, { status: 404 });
  return Response.json({ language: patient.language ?? "en", messages: patient.messages ?? [] });
}

/** A clinician's note (D4). Body: MessageRequest. Returns 201 and the CareTeamMessage, translation included. */
export async function POST(req: Request, ctx: RouteContext<"/api/patients/[id]/messages">) {
  const { id } = await ctx.params;
  const body = MessageRequest.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "body must have text or audioBase64", issues: body.error.issues }, { status: 400 });
  try {
    return Response.json(await sendMessage(id, body.data), { status: 201 });
  } catch (e) {
    if (e instanceof MessageError) return Response.json({ error: e.message }, { status: e.status });
    console.error("message failed", e);
    return Response.json({ error: "could not transcribe or translate the message" }, { status: 502 });
  }
}
