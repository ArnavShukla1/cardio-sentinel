import type { PatientFeatures } from "@/shared/features";
import type { ModelResult } from "@/shared/types";

/**
 * The Stage 1 model tool. This is the only place a probability comes from.
 * It calls the Python model service (model_service/serve.py, `npm run model`), which loads the exported
 * scikit-learn model and builds features with the exact training code. Drivers are the change in log-odds
 * when each piece of information is removed (positive = pushes risk up).
 *
 * If the service is not running this throws, rather than inventing a number. MODEL_STUB=1 returns a fixed
 * 0.5 with fake drivers for UI work without Python.
 */
const URL_BASE = process.env.MODEL_SERVICE_URL ?? "http://127.0.0.1:8765";

export interface ModelServiceResult extends ModelResult {
  tier: "low" | "elevated" | "high";
  components: { boosting: number; logistic: number };
  dev: boolean; // true while the app runs on the made-up dev model
}

async function call<T>(path: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${URL_BASE}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
  } catch (e) {
    throw new Error(`Model service not reachable at ${URL_BASE}. Start it with: npm run model (${(e as Error).message})`);
  }
  const json = await res.json();
  if (!res.ok) throw new Error(`Model service ${path} failed: ${json.error ?? res.status}`);
  return json as T;
}

const STUB: ModelServiceResult = {
  probability: 0.5,
  tier: "high",
  components: { boosting: 0.5, logistic: 0.5 },
  dev: true,
  imputedFields: [],
  topDrivers: [
    { feature: "Troponin", value: "185 → 342 ng/L", shap: 1.1 },
    { feature: "ECG", value: "T-wave Inverted", shap: 0.6 },
    { feature: "Chest pain or pressure", value: "in note", shap: -0.3 },
  ],
};

/** Score a patient. `asOfH` = hours since presentation; only data available by then is used (default: all 6 h). */
export async function predict(features: PatientFeatures, asOfH?: number): Promise<ModelServiceResult> {
  if (process.env.MODEL_STUB === "1") return STUB;
  return call<ModelServiceResult>("/predict", { record: features, as_of_h: asOfH ?? null });
}

/** Counterfactual run for "which test next" and chat what-ifs: same patient with some fields replaced. */
export async function predictWith(
  features: PatientFeatures,
  overrides: Partial<PatientFeatures>,
  asOfH?: number,
): Promise<ModelServiceResult> {
  return predict({ ...features, ...overrides }, asOfH);
}

/** Many what-ifs in one call (probabilities only, no drivers). Fast: one round trip for all of them. */
export async function predictMany(records: PatientFeatures[], asOfH?: number): Promise<number[]> {
  if (process.env.MODEL_STUB === "1") return records.map(() => 0.5);
  const { probabilities } = await call<{ probabilities: number[] }>("/predict_batch", { records, as_of_h: asOfH ?? null });
  return probabilities;
}
