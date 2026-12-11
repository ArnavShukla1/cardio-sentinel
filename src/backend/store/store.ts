import type { Patient } from "@/shared/types";
import { beds, seedPatients } from "./seed";

// ponytail: in-memory, lost on server restart. Fine for a demo; swap for SQLite if it must persist.
// Kept on globalThis so dev hot reload does not wipe it.
const g = globalThis as { __patients?: Map<string, Patient> };
const patients = (g.__patients ??= new Map(seedPatients.map((p) => [p.id, p])));

export const listPatients = () => [...patients.values()];
export const getPatient = (id: string) => patients.get(id);
export const savePatient = (p: Patient) => void patients.set(p.id, p);
export const deletePatient = (id: string) => void patients.delete(id);
export const emptyBeds = () => beds.filter((b) => !listPatients().some((p) => p.bed === b));
