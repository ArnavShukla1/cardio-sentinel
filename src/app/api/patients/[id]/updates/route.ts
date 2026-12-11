import { z } from "zod";
import { Ecg, ImagingOrder, LabResult, Vital } from "@/shared/features";
import type { TimelineEvent } from "@/shared/types";
import { getPatient, savePatient } from "@/backend/store/store";
import { rescore } from "@/backend/pipeline/run";
import { describeUpdate } from "@/backend/pipeline/updates";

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
 * both land), then re-scores. No Cohere call: the result is already structured.
 */
export async function POST(req: Request, ctx: RouteContext<"/api/patients/[id]/updates">) {
  const { id } = await ctx.params;
  const raw = await req.json().catch(() => null);
  if (raw?.type === "patient_report") return Response.json({ error: "patient reports not implemented yet (D3)" }, { status: 501 });
  const body = EventUpdate.safeParse(raw);
  if (!body.success) return Response.json({ error: "body must be { type: 'event', event: { kind: lab|vital|ecg|imaging, ... } }", issues: body.error.issues }, { status: 400 });

  const patient = getPatient(id);
  if (!patient) return Response.json({ error: "patient not found" }, { status: 404 });
  if (!patient.features) return Response.json({ error: "patient has no admission record yet" }, { status: 409 });

  const update = body.data.event;
  const event: TimelineEvent = { id: crypto.randomUUID(), kind: update.kind, ...describeUpdate(update), availableAt: new Date().toISOString(), update };
  savePatient({ ...patient, events: [...patient.events, event] });

  try {
    return Response.json(await rescore(id));
  } catch (e) {
    console.error("rescore failed", e);
    return Response.json({ error: "result saved, but scoring failed; is the model service running?" }, { status: 502 });
  }
}
