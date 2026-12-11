import { markRead } from "@/backend/messages/messages";

/** The tablet showed the message to the patient. Returns the message with readAt set. */
export async function POST(_req: Request, ctx: RouteContext<"/api/patients/[id]/messages/[messageId]/read">) {
  const { id, messageId } = await ctx.params;
  const message = markRead(id, messageId);
  return message ? Response.json(message) : Response.json({ error: "message not found" }, { status: 404 });
}
