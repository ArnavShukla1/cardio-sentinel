// The contract between frontend and backend. Change it in its own small PR so nobody is surprised.
import type { Ecg, ImagingOrder, LabResult, PatientFeatures, Vital } from "./features";

export type RiskLevel = "low" | "elevated" | "high";

export interface Citation {
  text: string; // the cited span in the answer
  sourceId: string; // guideline chunk id
  source: string; // guideline title / section
  passage: string; // the guideline passage shown when the citation is clicked
}

export interface CitedText {
  text: string;
  citations: Citation[];
}

// A guideline-based treatment option. Benefit and caution come only from cited guideline text, never from the model.
export interface TreatmentItem {
  treatment: CitedText; // drug/dose or intervention, and when it applies
  benefit: CitedText | null; // outcome benefit the guideline reports
  caution: CitedText | null; // guideline caution relevant to this patient (bleeding, renal dosing, ...)
}

export interface Driver {
  feature: string;
  value: number | string | null;
  shap: number;
}

export interface ModelResult {
  probability: number; // 0..1, always from the Stage 1 model, never from the LLM
  topDrivers: Driver[];
  imputedFields: string[];
}

export interface NextTest {
  test: string;
  ifHigh: number; // counterfactual probability
  ifNormal: number;
}

// One LLM section per UI panel.
export interface Analysis {
  whyMi: CitedText[];
  whyNotMi: CitedText[];
  nextTest: NextTest | null;
  actions: CitedText[];
  generatedAt: string;
}

export type EventKind = "lab" | "vital" | "ecg" | "imaging" | "patient_report" | "note";

/** A new result for the model, in the record's own shape (see shared/features.ts). */
export type ClinicalUpdate =
  | { kind: "lab"; lab: LabResult }
  | { kind: "vital"; vital: Vital }
  | { kind: "ecg"; ecg: Ecg }
  | { kind: "imaging"; imaging: ImagingOrder };

export interface TimelineEvent {
  id: string;
  kind: EventKind;
  label: string;
  value: string;
  availableAt: string; // ISO. Only events available at the current time are scored.
  update?: ClinicalUpdate; // lab/vital/ECG/imaging posted after admission; scored together with the note's record
}

export interface PatientReport {
  id: string;
  language: string;
  originalText: string;
  englishText: string;
  bodyMap: string[]; // body region ids
  submittedAt: string;
}

export interface RiskPoint {
  at: string;
  probability: number;
}

export interface Alert {
  id: string;
  patientId: string;
  reason: "threshold" | "red_flag";
  message: string;
  sentAt: string;
  acknowledgedAt: string | null;
}

export interface Patient {
  id: string;
  bed: string;
  age: number | null;
  sex: "M" | "F" | null;
  admissionReason: string;
  note: string; // admission note + appended patient-reported text
  features: PatientFeatures | null;
  events: TimelineEvent[];
  reports: PatientReport[];
  riskHistory: RiskPoint[];
  model: ModelResult | null;
  analysis: Analysis | null;
  alerts: Alert[];
}

// POST /api/patients
export interface AdmitRequest {
  note: string;
  bed?: string;
}

// POST /api/patients/[id]/updates
export type UpdateRequest =
  | { type: "event"; event: ClinicalUpdate }
  | {
      type: "patient_report";
      language: string; // BCP 47 code from the tablet: en, fr, hi, pa
      text?: string; // typed words, in the patient's language
      audioBase64?: string; // recorded voice, base64 without the data: prefix
      audioMimeType?: string; // REPORT_AUDIO_MIME (audio/wav) from shared/voice.ts. With voice, text is the transcript the patient confirmed
      bodyMap: string[]; // BodyRegionId values from shared/bodyMap.ts
    };

// POST /api/patients/[id]/chat
export interface ChatRequest {
  messages: { role: "user" | "assistant"; content: string }[];
}
export interface ChatResponse {
  reply: CitedText;
}
