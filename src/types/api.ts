/**
 * Typed API contract between the CardioSentinel frontend and its backend.
 *
 * The demo ships a MockApiClient (services/mockApi.ts) backed entirely by
 * synthetic data and simulated AI generation. A production deployment would
 * implement this same interface against the real service, where clinical
 * intelligence is powered by Cohere's models and the MI prediction model is
 * served by the clinical-informatics backend.
 */
import type { PatientRecord } from "./domain";
import type { AdmissionPrediction } from "./prediction";
import type { TimelineEvent } from "./timeline";
import type {
  MedicationConsideration,
  PlainLanguageBlock,
  ReferralSummary,
  SbarDraft,
} from "./handoff";
import type { LanguageCode, RoleId } from "./domain";

export interface HandoffContext {
  /** Epoch "now" on the simulated clock. */
  now: number;
  record: PatientRecord;
  prediction: AdmissionPrediction;
  /** Name of the user requesting the draft. */
  requestedBy: string;
  /** Role of the user requesting the draft. */
  requestedByRole: RoleId;
}

export interface ReferralContext {
  now: number;
  record: PatientRecord;
  prediction: AdmissionPrediction;
}

export interface MedicationReviewContext {
  now: number;
  record: PatientRecord;
}

export interface PlainLanguageContext {
  now: number;
  record: PatientRecord;
}

export interface AcknowledgeLabInput {
  labId: string;
  by: string;
  at: number;
}

export interface CardioApiClient {
  getPatientRecord(): Promise<PatientRecord>;
  getTimeline(): Promise<TimelineEvent[]>;
  getAdmissionPrediction(): Promise<AdmissionPrediction>;

  /** Simulated Cohere-powered SBAR handoff generation. */
  composeHandoffDraft(ctx: HandoffContext): Promise<SbarDraft>;

  /** Simulated Cohere-powered referral summary generation. */
  composeReferralSummary(ctx: ReferralContext): Promise<ReferralSummary>;

  /** Simulated evidence-grounded medication considerations (discussion points). */
  composeMedicationConsiderations(
    ctx: MedicationReviewContext
  ): Promise<MedicationConsideration[]>;

  /** Plain-language patient explanation, in the selected language. */
  composePlainLanguageBlocks(
    ctx: PlainLanguageContext,
    language: LanguageCode
  ): Promise<PlainLanguageBlock[]>;

  /** Record a nurse's acknowledgement of a new lab result. */
  acknowledgeLabResult(input: AcknowledgeLabInput): Promise<void>;
}
