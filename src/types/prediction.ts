/**
 * Admission-time (index) MI risk prediction — SYNTHETIC MODEL OUTPUT.
 *
 * Product rule: the prediction is generated ONCE at admission from
 * admission-time features and is then PRESERVED. Subsequent clinical
 * observations (labs, vitals, notes) never mutate it; they are tracked
 * separately as post-admission observations.
 */

export interface PredictionFeature {
  id: string;
  label: string;
  /** Simulated feature attribution weight, signed. Display only. */
  contribution: number; // -1..1
  direction: "raises" | "lowers";
  detail: string;
  /** Marks an input the model could not use because it was not documented. */
  isDataGap?: boolean;
}

export interface AdmissionPrediction {
  modelId: string; // e.g. "CardioSentinel-Index v0.9-demo"
  generatedAt: number; // == patient.admittedAt (preserved)
  horizonHours: number; // risk horizon, e.g. 6
  /** Simulated probability of MI within horizon. DEMO VALUE — not a real model output. */
  probability: number; // 0..1
  riskBand: "low" | "enhanced" | "high";
  bandLabel: string;
  features: PredictionFeature[];
  immutableNote: string;
}
