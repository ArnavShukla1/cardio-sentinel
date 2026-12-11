import { listPatients } from "@/backend/store/store";

export function GET() {
  return Response.json(listPatients());
}

// Admit from a pasted note. Body: AdmitRequest. Returns Patient.
export function POST() {
  return Response.json({ error: "not implemented" }, { status: 501 });
}
