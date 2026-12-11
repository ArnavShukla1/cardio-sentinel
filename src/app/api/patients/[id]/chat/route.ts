import { z } from "zod";
import { ChatError, chat } from "@/backend/chat/chat";

const ChatRequestBody = z.object({
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().trim().min(1).max(4000) }))
    .min(1)
    .max(40),
});

/** Body: ChatRequest (the last message is the clinician's new question). Returns ChatResponse, a cited reply. */
export async function POST(req: Request, ctx: RouteContext<"/api/patients/[id]/chat">) {
  const { id } = await ctx.params;
  const body = ChatRequestBody.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "body must be { messages: [{ role: 'user'|'assistant', content: string }] }", issues: body.error.issues }, { status: 400 });
  try {
    return Response.json(await chat(id, { messages: body.data.messages }));
  } catch (e) {
    if (e instanceof ChatError) return Response.json({ error: e.message }, { status: e.status });
    console.error("chat failed", e);
    return Response.json({ error: "chat failed; is the model service running?" }, { status: 502 });
  }
}
