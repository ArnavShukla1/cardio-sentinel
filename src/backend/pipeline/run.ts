import type { Patient } from "@/shared/types";

/**
 * Runs on intake and on every update (debounced, see config.debounceMs):
 *   1. extraction/extract  -> features (only events available now)
 *   2. model/predict       -> probability + drivers (always)
 *   3. rag + LLM sections  -> analysis (only when shouldRerunLlm)
 *   4. alerts              -> in-app alert when risk crosses the threshold upward
 * Writes results back to the store and returns the updated patient.
 */
export async function runPipeline(patientId: string): Promise<Patient> {
  throw new Error(`not implemented: runPipeline (${patientId})`);
}

/** True when risk moved by config.rerunRiskDelta, crossed the threshold, or features changed. */
export function shouldRerunLlm(before: Patient, after: Patient): boolean {
  throw new Error(`not implemented: shouldRerunLlm (${before.id}, ${after.id})`);
}
