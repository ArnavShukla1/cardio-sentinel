import { ZodError } from "zod";
import { OrderError } from "@/backend/orders/orders";
import { sendNurseNote } from "@/backend/orders/nurseNotes";

/** Send a note to the nurse (body: NurseNoteRequest). 201 with the NurseNote; the nurse's phone gets a push. */
export async function POST(req: Request, ctx: RouteContext<"/api/patients/[id]/nurse-notes">) {
  const { id } = await ctx.params;
  try {
    return Response.json(sendNurseNote(id, (await req.json().catch(() => null)) ?? {}), { status: 201 });
  } catch (e) {
    if (e instanceof OrderError) return Response.json({ error: e.message }, { status: e.status });
    if (e instanceof ZodError) return Response.json({ error: e.issues[0]?.message ?? "invalid note" }, { status: 400 });
    throw e;
  }
}
