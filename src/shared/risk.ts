import type { RiskLevel } from "./types";

/**
 * Risk tiers shared by the board colours, the queue, the uncertainty highlight and the nurse alert.
 * They come from the model's own out-of-fold scores on the 12,000 labelled encounters:
 *   elevatedFrom = median score  -> below it, MI rate ~0.6% (half the ward, safely quiet)
 *   highFrom     = 90th percentile -> at or above it, MI rate ~32%, holding ~60% of all MIs
 * DEV values from the made-up dev model until the export: replace with mi_model.joblib["tiers"]
 * (low_below -> elevatedFrom, high_from -> highFrom). The model service warns at startup if they differ.
 */
export const RISK_TIERS = {
  elevatedFrom: 0.013,
  highFrom: 0.082,
} as const;

/** A nurse alert fires when risk crosses this upward. */
export const ALERT_THRESHOLD = RISK_TIERS.highFrom;

export function riskLevel(probability: number | null | undefined): RiskLevel | null {
  if (probability == null) return null;
  if (probability >= RISK_TIERS.highFrom) return "high";
  if (probability >= RISK_TIERS.elevatedFrom) return "elevated";
  return "low";
}
