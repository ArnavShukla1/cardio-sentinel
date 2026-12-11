import { z } from "zod";
import type { Patient } from "@/shared/types";
import { deletePatient, emptyBeds, listPatients, savePatient } from "@/backend/store/store";
import { runPipeline } from "@/backend/pipeline/run";

export function GET() {
  return Response.json(listPatients());
}

const AdmitRequest = z.object({ note: z.string().trim().min(1), bed: z.string().optional() });

// Admit from a pasted note into the requested bed or the first empty one. Body: AdmitRequest. Returns Patient.
export async function POST(req: Request) {
  const body = AdmitRequest.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "body must be { note: string, bed?: string }" }, { status: 400 });

  const free = emptyBeds();
  const bed = body.data.bed ?? free[0];
  if (!bed || !free.includes(bed)) return Response.json({ error: `bed ${bed ?? ""} is not free`.trim() }, { status: 409 });

  // Saved before the await so a second paste cannot take the same bed.
  const patient: Patient = {
    id: crypto.randomUUID(),
    bed,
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
    return Response.json({ error: `extraction failed: ${(e as Error).message}` }, { status: 502 });
  }
}
