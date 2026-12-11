import { z } from "zod";
import type { NurseNote } from "@/shared/types";
import { getPatient, savePatient } from "@/backend/store/store";
import { pushToPhone, who } from "@/backend/alerts/notify";
import { OrderError } from "./orders";

// A clinician's note to the nurse about a patient. English only (staff to staff), shown in the nurse's queue
// next to the tests to collect, with a phone push.

export const NurseNoteRequest = z.object({
  text: z.string().trim().min(1, "note is empty").max(1000),
  from: z.string().trim().min(1).max(60).default("Clinician"),
});

export function sendNurseNote(patientId: string, input: unknown): NurseNote {
  const patient = getPatient(patientId);
  if (!patient) throw new OrderError(404, "patient not found");
  const req = NurseNoteRequest.parse(input);
  const note: NurseNote = { id: crypto.randomUUID(), ...req, sentAt: new Date().toISOString(), seenAt: null };
  savePatient({ ...patient, nurseNotes: [...(patient.nurseNotes ?? []), note] });
  // Bed and action only (ntfy topics are public); the note itself is in the app behind the link
  void pushToPhone({
    title: "OneWard - Note for nurse",
    body: `Bed ${patient.bed}: new note from ${note.from}. Open OneWard to read it.`,
    patientId,
    priority: "default",
    tags: "memo",
    path: "/nurse",
    imessage: `OneWard · Note for nurse · ${who(patient)}\n"${note.text}"\n— ${note.from}`,
  });
  return note;
}

export function markNurseNoteSeen(patientId: string, noteId: string): NurseNote {
  const patient = getPatient(patientId);
  const note = patient?.nurseNotes?.find((n) => n.id === noteId);
  if (!patient || !note) throw new OrderError(404, "note not found");
  if (note.seenAt) return note;
  const seen: NurseNote = { ...note, seenAt: new Date().toISOString() };
  savePatient({ ...patient, nurseNotes: patient.nurseNotes!.map((n) => (n.id === noteId ? seen : n)) });
  return seen;
}
