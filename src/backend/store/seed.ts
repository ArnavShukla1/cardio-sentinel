import type { Patient } from "@/shared/types";

// Synthetic patients for the prepopulated board. Add more here; never real patient data.
const blank = { features: null, events: [], reports: [], riskHistory: [], model: null, analysis: null, alerts: [] };

export const seedPatients: Patient[] = [
  { ...blank, id: "p1", bed: "4A", age: 71, sex: "F", admissionReason: "Pneumonia", note: "" },
  { ...blank, id: "p2", bed: "4B", age: 58, sex: "M", admissionReason: "Cellulitis", note: "" },
];

export const beds = ["4A", "4B", "4C", "4D", "5A", "5B", "5C", "5D"];
