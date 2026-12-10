import type { RoleId } from "./domain";

/**
 * AI-assisted clinical handoff (SBAR).
 * Drafts are produced by the simulated AI service, then require explicit
 * clinician approval before they are shared to the care-team timeline.
 */
export interface SbarDraft {
  situation: string;
  background: string;
  assessment: string;
  recommendation: string;
  generatedAt: number;
  generatedFor: RoleId; // role that requested the draft
}

export type HandoffStatus = "draft" | "pending-approval" | "approved";

export interface HandoffRecord {
  id: string;
  draft: SbarDraft;
  status: HandoffStatus;
  requestedBy: string; // user name
  approvedBy?: string; // clinician name (must be physician/cardiologist in demo)
  approvedAt?: number;
  sharedAt?: number;
}

/** Cardiology referral summary assembled from shared patient state (simulated AI). */
export interface ReferralSummary {
  id: string;
  generatedAt: number;
  history: string[];
  symptoms: string[];
  ecgFindings: string[];
  troponinNarrative: string;
  reviewedBy?: string;
  reviewedAt?: number;
}

/** Pharmacist-facing medication consideration (simulated AI, discussion points only). */
export interface MedicationConsideration {
  id: string;
  title: string;
  detail: string;
  relatedMedication?: string;
  relatedComorbidity?: string;
}

/** Plain-language block for the patient workspace. */
export interface PlainLanguageBlock {
  id: string;
  heading: string;
  body: string[];
  /** Marks the repeat-result explanation so it animates in when it appears. */
  isNew?: boolean;
}
