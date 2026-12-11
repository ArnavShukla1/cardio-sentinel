import { z } from "zod";
import { Ecg, ImagingOrder, LabResult, Vital } from "@/shared/features";
import type { TimelineEvent } from "@/shared/types";
import { getPatient, savePatient } from "@/backend/store/store";
import { requestAnalysis, rescore } from "@/backend/pipeline/run";
import { describeUpdate } from "@/backend/pipeline/updates";
import { acceptPatientReport, PatientReportUpdate, processPatientReport } from "@/backend/pipeline/patientReport";
import { alertsFor, raise } from "@/backend/alerts/alert";
import { after } from "next/server";

const EventUpdate = z.object({
  type: z.literal("event"),
  event: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("lab"), lab: LabResult }),
    z.object({ kind: z.literal("vital"), vital: Vital }),
    z.object({ kind: z.literal("ecg"), ecg: Ecg }),
    z.object({ kind: z.literal("imaging"), imaging: ImagingOrder }),
  ]),
});

/**
 * A new lab, vital, ECG or imaging order for an admitted patient. Body: UpdateRequest. Returns the
 * re-scored Patient. Adds the result to the timeline (saved before scoring, so two updates at once
 * both land), then re-scores. No Cohere call: the result is already structured. A threshold alert
 * goes up when risk crossed upward (mirroring the patient-report path), and the LLM sections are
 * re-run in the background when shouldRerunLlm says they are stale (patient.analysis, debounced).
 */
export async function POST(req: Request, ctx: RouteContext<"/api/patients/[id]/updates">) {
  const { id } = await ctx.params;
  const raw = await req.json().catch(() => null);
  if (raw?.type === "patient_report") return patientReport(id, raw);
  const body = EventUpdate.safeParse(raw);
  if (!body.success) return Response.json({ error: "body must be { type: 'event', event: { kind: lab|vital|ecg|imaging, ... } }", issues: body.error.issues }, { status: 400 });

  const patient = getPatient(id);
  if (!patient) return Response.json({ error: "patient not found" }, { status: 404 });
  if (!patient.features) return Response.json({ error: "patient has no admission record yet" }, { status: 409 });

  const update = body.data.event;
  const event: TimelineEvent = { id: crypto.randomUUID(), kind: update.kind, ...describeUpdate(update), availableAt: new Date().toISOString(), update };
  savePatient({ ...patient, events: [...patient.events, event] });

  try {
    const after = await rescore(id);
    raise(id, alertsFor(patient, after).filter((a) => a.reason === "threshold"));
    requestAnalysis(id, patient, after);
    return Response.json(after);
  } catch (e) {
    console.error("rescore failed", e);
    return Response.json({ error: "result saved, but scoring failed; is the model service running?" }, { status: 502 });
  }
}

/**
 * A report from the bedside tablet (D3). Saved and answered at once (202, with the patient), so the patient is
 * never left waiting on Cohere. Then, after the response: transcribe and translate, red-flag alert within
 * seconds, add the reported symptoms, re-score.
 */
function patientReport(id: string, raw: unknown) {
  const body = PatientReportUpdate.safeParse(raw);
  if (!body.success) return Response.json({ error: "invalid patient report", issues: body.error.issues }, { status: 400 });
  if (!getPatient(id)) return Response.json({ error: "patient not found" }, { status: 404 });
  const { patient, report } = acceptPatientReport(id, body.data);
  after(() => processPatientReport(id, report.id, body.data).catch((e) => console.error("patient report processing failed", e)));
  return Response.json(patient, { status: 202 });
}
