/**
 * Shared domain contracts for the CardioSentinel demo platform.
 *
 * Everything here describes SYNTHETIC demonstration data for the official
 * demo patient (Mr. Ashok Shah). No real patient data is involved.
 */

export type RoleId = "nurse" | "physician" | "cardiologist" | "pharmacist" | "patient";

export interface ClinicalUser {
  id: string;
  role: RoleId;
  name: string;
  credentials: string; // e.g. "RN", "MD"
  title: string; // e.g. "Emergency Physician"
}

/** Language options for the patient-facing workspace (demo translations). */
export type LanguageCode = "en" | "hi" | "es" | "zh";

export interface LanguageOption {
  code: LanguageCode;
  label: string;
  englishLabel: string;
}

export const LANGUAGES: LanguageOption[] = [
  { code: "en", label: "English", englishLabel: "English" },
  { code: "hi", label: "हिन्दी", englishLabel: "Hindi" },
  { code: "es", label: "Español", englishLabel: "Spanish" },
  { code: "zh", label: "中文", englishLabel: "Chinese" },
];

export interface Comorbidity {
  id: string;
  label: string;
  detail: string;
}

export interface MedicationOrder {
  id: string;
  name: string;
  dose: string;
  route: string;
  schedule: string;
  origin: "home" | "inpatient";
  status: "active" | "pending-review" | "held-for-review" | "discontinued";
  note?: string;
}

export interface VitalSigns {
  id: string;
  recordedAt: number; // epoch ms (simulated clock)
  recordedBy: string; // ClinicalUser id, or "triage"
  systolic: number; // mmHg
  diastolic: number; // mmHg
  heartRate: number; // bpm
  respiratoryRate: number; // per min
  oxygenSaturation: number; // %
  temperature: number; // °C
  painScore: number; // 0-10
}

export interface LabResult {
  id: string;
  panel: string; // "Cardiac markers", "Renal function", ...
  name: string; // "High-sensitivity troponin T"
  value: number;
  unit: string;
  /** Lab-configured reference range (synthetic demo configuration). */
  referenceRange: string;
  flagged: "normal" | "raised" | "critical";
  collectedAt: number; // epoch ms (simulated)
  resultedAt: number; // epoch ms (simulated) — result becomes visible at this time
  /** Previous result of the same assay, for delta display. */
  priorValue?: number;
  priorCollectedAt?: number;
  status: "resulted" | "acknowledged";
  acknowledgedBy?: string; // ClinicalUser name
  acknowledgedAt?: number;
  /** True once the platform has broadcast this result to the care team. */
  broadcast: boolean;
}

export interface Patient {
  id: string;
  name: string;
  age: number;
  sex: "male" | "female";
  mrn: string;
  ward: string;
  bed: string;
  admittedAt: number; // epoch ms (simulated)
  presentingComplaint: string;
  allergies: string[];
  comorbidities: Comorbidity[];
  medications: MedicationOrder[];
  socialNotes: string[];
  preferredLanguage: LanguageCode;
  interpreterRequired: boolean;
}

export interface PatientRecord {
  patient: Patient;
  vitals: VitalSigns[];
  labs: LabResult[];
}

/** A clinical investigation / order that is still outstanding or in progress. */
export interface InvestigationOrder {
  id: string;
  name: string;
  detail: string;
  orderedAt: number;
  dueAt?: number;
  status: "in-progress" | "awaiting-sample" | "due" | "completed" | "resulted";
  completedAt?: number;
  completedBy?: string;
}

/** Information the physician still needs (documentation gaps). */
export interface InformationGap {
  id: string;
  label: string;
  detail: string;
  requested: boolean;
  requestedAt?: number;
  source: "history" | "records" | "labs" | "imaging";
}
