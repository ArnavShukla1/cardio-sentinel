import type { PatientFeatures } from "@/shared/features";
import type { ModelResult } from "@/shared/types";

/**
 * The Stage 1 model tool. This is the only place a probability comes from.
 * STUB: returns 0.5 until the weights are exported. Then load config.modelPath
 * (XGBoost JSON) here and return real SHAP drivers. Keep the signature.
 */
export function predict(features: PatientFeatures): ModelResult {
  return {
    probability: 0.5,
    topDrivers: [],
    imputedFields: Object.entries(features)
      .filter(([, v]) => v === null)
      .map(([k]) => k),
  };
}

/** Counterfactual run for "which test next" and chat what-ifs. */
export function predictWith(features: PatientFeatures, overrides: Partial<PatientFeatures>): ModelResult {
  return predict({ ...features, ...overrides });
}
