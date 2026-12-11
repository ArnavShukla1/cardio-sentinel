import { OrderError } from "@/backend/orders/orders";
import { markNurseNoteSeen } from "@/backend/orders/nurseNotes";

/** The nurse has seen the note. */
export async function POST(_req: Request, ctx: RouteContext<"/api/patients/[id]/nurse-notes/[noteId]">) {
  const { id, noteId } = await ctx.params;
  try {
    return Response.json(markNurseNoteSeen(id, noteId));
  } catch (e) {
    if (e instanceof OrderError) return Response.json({ error: e.message }, { status: e.status });
    throw e;
  }
}
