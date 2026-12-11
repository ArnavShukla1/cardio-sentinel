import { getPatient } from "@/backend/store/store";

export async function GET(_req: Request, ctx: RouteContext<"/api/patients/[id]">) {
  const { id } = await ctx.params;
  const patient = getPatient(id);
  return patient ? Response.json(patient) : Response.json({ error: "not found" }, { status: 404 });
}
