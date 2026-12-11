import { z } from "zod";
import type { Patient } from "@/shared/types";
import { deletePatient, emptyBeds, listPatients, savePatient } from "@/backend/store/store";
import { beds } from "@/backend/store/seed";
import { runPipeline, scoreUnscored } from "@/backend/pipeline/run";

// Scores seeded (or otherwise unscored) patients first; if the model service is down they are listed unscored.
export async function GET() {
  await scoreUnscored();
  return Response.json(listPatients());
}

const AdmitRequest = z.object({
  note: z.string().trim().min(1).max(50_000),
  bed: z.string().min(1).optional(),
  name: z.string().trim().max(80).optional(),
});

// Admit from a pasted note into the requested bed or the first empty one. Body: AdmitRequest. Returns Patient.
export async function POST(req: Request) {
  const body = AdmitRequest.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "body must be { note: string (max 50,000 chars), bed?: string }" }, { status: 400 });
  if (body.data.bed && !beds.includes(body.data.bed)) return Response.json({ error: `no bed ${body.data.bed} on this ward` }, { status: 400 });

  const free = emptyBeds();
  const bed = body.data.bed ?? free[0];
  if (!bed) return Response.json({ error: "no free beds" }, { status: 409 });
  if (!free.includes(bed)) return Response.json({ error: `bed ${bed} is not free` }, { status: 409 });

  // Saved before the await so a second paste cannot take the same bed.
  const patient: Patient = {
    id: crypto.randomUUID(),
    bed,
    ...(body.data.name ? { name: body.data.name } : {}),
    age: null,
    sex: null,
    admissionReason: "",
    note: body.data.note,
    features: null,
    events: [],
    reports: [],
    riskHistory: [],
    model: null,
    analysis: null,
    alerts: [],
  };
  savePatient(patient);

  try {
    return Response.json(await runPipeline(patient.id), { status: 201 });
  } catch (e) {
    deletePatient(patient.id); // no half-admitted patient on the board
    console.error("admit failed", e);
    return Response.json({ error: "could not read the note, try again" }, { status: 502 });
  }
}
