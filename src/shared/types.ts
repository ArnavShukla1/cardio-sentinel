// The contract between frontend and backend. Change it in its own small PR so nobody is surprised.
import type { Ecg, ImagingOrder, LabResult, PatientFeatures, Vital } from "./features";

export type RiskLevel = "low" | "elevated" | "high";

export interface Citation {
  text: string; // the cited span in the answer, or (treatment plan) the verbatim span of the guideline passage
  sourceId: string; // guideline chunk id
  source: string; // guideline title / section
  passage: string; // the guideline passage shown when the citation is clicked
}

export interface CitedText {
  text: string;
  citations: Citation[];
}

// Show above any treatment plan: the model is diagnostic only and the plan holds only if MI/ACS is confirmed.
export const TREATMENT_PLAN_HEADER =
  "If MI/ACS is confirmed: guideline options to consider. Benefits are reported trial/guideline evidence, not estimated for this patient.";

// A guideline-based treatment option. Each text is a short model summary checked against its citation, the verbatim
// guideline sentence shown beneath it.
export interface TreatmentItem {
  treatment: CitedText; // drug/dose or intervention, and when it applies
  benefit: CitedText | null; // trial/guideline-reported outcome benefit of that drug; not this patient's benefit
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
  hasAudio?: boolean; // the patient's recording: GET /api/patients/[id]/reports/[reportId]/audio
  riskBefore?: number | null; // MI probability just before this report, and after the re-score it caused
  riskAfter?: number | null;
}

// POST /api/translate -> { text }: English text into a VOICE_LANGUAGES language, for the clinician to read
export interface TranslateRequest {
  text: string;
  to: string;
}

/**
 * A message from the care team to the patient's tablet (D4, D5): the clinician's words, translated into the
 * patient's language. The clinician's recording, if any, is served separately (GET .../messages/[messageId]/audio)
 * so polling the patient never downloads audio.
 */
export interface CareTeamMessage {
  id: string;
  from: string; // shown to the patient, e.g. "Your nurse"
  originalText: string; // what the clinician said or typed, in English
  language: string; // the patient's language: en, fr, hi, pa
  translatedText: string; // in the patient's language (same as originalText for English)
  hasAudio: boolean;
  sentAt: string;
  readAt: string | null;
}

export interface RiskPoint {
  at: string;
  probability: number;
}

export interface Alert {
  id: string;
  patientId: string;
  reason: "threshold" | "red_flag" | "clinical_concern"; // clinical_concern: the LLM judge of a patient report
  message: string;
  sentAt: string;
  acknowledgedAt: string | null;
}

export interface Patient {
  id: string;
  bed: string;
  name?: string; // synthetic display name; absent for notes admitted without one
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
  analysisError?: string | null; // set when the last analysis run failed; the UI shows "unavailable" instead of loading
  treatmentPlan?: TreatmentItem[] | null; // proposeTreatment (rag/treatment.ts); [] when low risk or nothing verified
  alerts: Alert[];
  language?: string; // the patient's language, from their latest tablet check-in; messages are translated into it
  messages?: CareTeamMessage[]; // care team -> patient, newest last
  orders?: TestOrder[]; // tests the clinician ordered for the nurse to collect, newest last
  nurseNotes?: NurseNote[]; // clinician -> nurse, English, newest last
}

/** A note from the clinician to the nurse about this patient (English, not translated). Phone push + queue. */
export interface NurseNote {
  id: string;
  from: string;
  text: string;
  sentAt: string;
  seenAt: string | null; // the nurse tapped "Seen"
}

// POST /api/patients/[id]/nurse-notes -> 201 NurseNote; POST /api/patients/[id]/nurse-notes/[noteId] marks it seen
export interface NurseNoteRequest {
  text: string;
  from?: string; // default "Clinician"
}

/** A test the clinician ordered from the patient's page; the nurse sees it on the board and gets a phone push. */
export interface TestOrder {
  id: string;
  test: string; // a name from ORDERABLE_TESTS (shared/tests.ts)
  priority: "stat" | "routine";
  note: string; // instructions for the nurse, may be ""
  orderedBy: string;
  orderedAt: string;
  status: "ordered" | "done" | "cancelled";
  updatedAt: string;
}

// POST /api/patients/[id]/orders -> 201 TestOrder
export interface OrderRequest {
  test: string;
  priority?: "stat" | "routine"; // default routine
  note?: string;
  orderedBy?: string;
}

// POST /api/patients/[id]/orders/[orderId] -> 200 TestOrder
export interface OrderUpdate {
  status: "done" | "cancelled";
}

// POST /api/patients
export interface AdmitRequest {
  note: string;
  bed?: string;
  name?: string;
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

// POST /api/patients/[id]/messages: a clinician's note to the patient. Text, or a recording that is transcribed.
export interface MessageRequest {
  from?: string; // defaults to "Your care team"
  text?: string; // English
  audioBase64?: string; // REPORT_AUDIO_MIME (16 kHz WAV), base64 without the data: prefix
  audioMimeType?: string;
  language?: string; // VOICE_LANGUAGES code to translate into; defaults to the patient's language from check-in
}

// POST /api/patients/[id]/chat
export interface ChatRequest {
  messages: { role: "user" | "assistant"; content: string }[];
}
export interface ChatResponse {
  reply: CitedText;
}
