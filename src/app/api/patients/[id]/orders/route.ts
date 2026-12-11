import { ZodError } from "zod";
import { createOrder, OrderError } from "@/backend/orders/orders";

/** Order a test for the nurse (body: OrderRequest). 201 with the TestOrder; the nurse's phone gets a push. */
export async function POST(req: Request, ctx: RouteContext<"/api/patients/[id]/orders">) {
  const { id } = await ctx.params;
  try {
    return Response.json(createOrder(id, (await req.json().catch(() => null)) ?? {}), { status: 201 });
  } catch (e) {
    if (e instanceof OrderError) return Response.json({ error: e.message }, { status: e.status });
    if (e instanceof ZodError) return Response.json({ error: "invalid order", issues: e.issues }, { status: 400 });
    throw e;
  }
}
