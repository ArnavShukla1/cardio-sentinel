import type { PatientRecord } from "@/shared/record";
import type { ModelResult } from "@/shared/types";
import { buildFeatures } from "./features";

/**
 * The Stage 1 model tool. This is the only place a probability comes from.
 * STUB: features are real (ported from the notebook); the probability is 0.5 until the model's
 * JSON export arrives. Then run the 5 boosted-tree models + logistic regression here, averaged in
 * log-odds as in the notebook's predict(). Keep the signature.
 */
export function predict(record: PatientRecord, nowH?: number): ModelResult {
  const features = buildFeatures(record, nowH);
  return {
    probability: 0.5,
    topDrivers: [],
    features,
    imputedFields: Object.entries(features)
      .filter(([, v]) => v === null)
      .map(([k]) => k),
  };
}

/** Counterfactual run for "which test next" and chat what-ifs: change the record, score again. */
export function predictWith(record: PatientRecord, change: (r: PatientRecord) => PatientRecord, nowH?: number): ModelResult {
  return predict(change(structuredClone(record)), nowH);
}
