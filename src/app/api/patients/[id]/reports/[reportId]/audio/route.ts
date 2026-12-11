import { getPatient } from "@/backend/store/store";
import { reportAudio } from "@/backend/pipeline/patientReport";

/** The patient's own recording from the bedside tablet, for the clinician to listen to. */
export async function GET(_req: Request, ctx: RouteContext<"/api/patients/[id]/reports/[reportId]/audio">) {
  const { id, reportId } = await ctx.params;
  const clip = getPatient(id)?.reports.some((r) => r.id === reportId) ? reportAudio(reportId) : undefined;
  if (!clip) return Response.json({ error: "no recording for this report" }, { status: 404 });
  return new Response(Buffer.from(clip.base64, "base64"), { headers: { "Content-Type": clip.mimeType, "Cache-Control": "private, max-age=3600" } });
}
