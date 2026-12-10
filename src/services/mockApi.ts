/**
 * Mock API client — implements the typed CardioApiClient contract entirely
 * with synthetic data. In production this would talk to the CardioSentinel
 * backend (which calls Cohere for clinical intelligence and serves the MI
 * prediction model).
 */
import type {
  AcknowledgeLabInput,
  CardioApiClient,
  HandoffContext,
  MedicationReviewContext,
  PlainLanguageContext,
  ReferralContext,
} from "../types/api";
import type { PatientRecord } from "../types/domain";
import type { AdmissionPrediction } from "../types/prediction";
import type { TimelineEvent } from "../types/timeline";
import type {
  HandoffRecord,
  MedicationConsideration,
  PlainLanguageBlock,
  ReferralSummary,
  SbarDraft,
} from "../types/handoff";
import type { LanguageCode } from "../types/domain";
import { LABS, PATIENT, PREDICTION, TIMELINE, VITALS, REPEAT_TROPONIN_RESULTED_AT, at } from "../data/seed";
import {
  composeMedicationConsiderations,
  composePlainLanguageBlocks,
  composeReferralSummary,
  composeSbarDraft,
  latency,
} from "./simulatedAi";

export class MockApiClient implements CardioApiClient {
  async getPatientRecord(): Promise<PatientRecord> {
    await latency(500);
    return { patient: PATIENT, vitals: VITALS, labs: LABS };
  }

  async getTimeline(): Promise<TimelineEvent[]> {
    await latency(400);
    return TIMELINE;
  }

  async getAdmissionPrediction(): Promise<AdmissionPrediction> {
    await latency(300);
    return PREDICTION;
  }

  async composeHandoffDraft(ctx: HandoffContext): Promise<SbarDraft> {
    return composeSbarDraft(ctx);
  }

  async composeReferralSummary(ctx: ReferralContext): Promise<ReferralSummary> {
    return composeReferralSummary(ctx);
  }

  async composeMedicationConsiderations(
    ctx: MedicationReviewContext
  ): Promise<MedicationConsideration[]> {
    return composeMedicationConsiderations(ctx);
  }

  async composePlainLanguageBlocks(
    ctx: PlainLanguageContext,
    language: LanguageCode
  ): Promise<PlainLanguageBlock[]> {
    const repeatVisible = ctx.now >= REPEAT_TROPONIN_RESULTED_AT;
    return composePlainLanguageBlocks(ctx, language, repeatVisible);
  }

  /** In the demo the store performs the mutation; this records the intent. */
  async acknowledgeLabResult(input: AcknowledgeLabInput): Promise<void> {
    await latency(350);
    void input;
  }

  /** Demo helper: the cardiology consult slot. */
  referralRequestedAt(): number {
    return at(9, 35);
  }

  /** Demo helper: history of handoff records starts empty. */
  handoffHistory(): HandoffRecord[] {
    return [];
  }
}
