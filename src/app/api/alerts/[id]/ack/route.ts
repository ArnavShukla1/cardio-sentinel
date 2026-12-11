import { acknowledgeAlert } from "@/backend/alerts/alert";

// Acknowledge an alert. Returns Alert. Acknowledging twice keeps the first time.
export async function POST(_req: Request, ctx: RouteContext<"/api/alerts/[id]/ack">) {
  const { id } = await ctx.params;
  const alert = acknowledgeAlert(id);
  return alert ? Response.json(alert) : Response.json({ error: "alert not found" }, { status: 404 });
}
