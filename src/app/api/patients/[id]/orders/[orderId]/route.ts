import { ZodError } from "zod";
import { OrderError, updateOrder } from "@/backend/orders/orders";

/** The nurse collected the test, or the clinician cancelled it (body: OrderUpdate). */
export async function POST(req: Request, ctx: RouteContext<"/api/patients/[id]/orders/[orderId]">) {
  const { id, orderId } = await ctx.params;
  try {
    return Response.json(updateOrder(id, orderId, await req.json().catch(() => null)));
  } catch (e) {
    if (e instanceof OrderError) return Response.json({ error: e.message }, { status: e.status });
    if (e instanceof ZodError) return Response.json({ error: "body must be { status: 'done' | 'cancelled' }", issues: e.issues }, { status: 400 });
    throw e;
  }
}
