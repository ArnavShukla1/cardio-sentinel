"use client";

import { useMemo, useSyncExternalStore } from "react";
import type { Patient } from "@/shared/types";
import { recentDeltaPct, riskBand, unackedAlerts, type RiskBand } from "@/frontend/lib/api";

const ORDER_KEY = "cardio-sentinel:queue-order";
const ORDER_EVENT = "cardio-sentinel:queue-order-changed";

/**
 * Shared clinician queue order store (localStorage-backed) so Ward 3D, Flat Ward,
 * and Queue stay 100% synchronized on who is #1, #2, #3...
 */
export const orderStore = {
  subscribe(cb: () => void) {
    window.addEventListener("storage", cb);
    window.addEventListener(ORDER_EVENT, cb);
    return () => {
      window.removeEventListener("storage", cb);
      window.removeEventListener(ORDER_EVENT, cb);
    };
  },
  get: () => localStorage.getItem(ORDER_KEY),
  getServer: () => null,
  set(ids: string[] | null) {
    if (ids) localStorage.setItem(ORDER_KEY, JSON.stringify(ids));
    else localStorage.removeItem(ORDER_KEY);
    window.dispatchEvent(new Event(ORDER_EVENT));
  },
};

function parseOrder(raw: string | null): string[] | null {
  try {
    const v = JSON.parse(raw ?? "null");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : null;
  } catch {
    return null;
  }
}

/** Deterministic clinical urgency score: red-flag alerts > alerts > MI probability > rising delta. */
export function urgencyScore(p: Patient): number {
  const al = unackedAlerts(p);
  const hasRed = al.some((a) => a.reason === "red_flag") ? 1000 : 0;
  const hasAlert = al.length > 0 ? 500 : 0;
  const prob = (p.model?.probability ?? -0.01) * 100;
  const rise = Math.max(0, recentDeltaPct(p)) * 1.5;
  return hasRed + hasAlert + prob + rise;
}

/**
 * The clinician's own order, if they moved anyone: their list first, and any patient not in it (newly admitted)
 * slotted in by urgency, just before the first patient they outrank.
 */
function applyManualOrder(auto: Patient[], manual: string[]): Patient[] {
  const byId = new Map(auto.map((p) => [p.id, p]));
  const out = manual.filter((id) => byId.has(id)).map((id) => byId.get(id)!);
  for (const p of auto) {
    if (manual.includes(p.id)) continue;
    const at = out.findIndex((q) => urgencyScore(q) < urgencyScore(p));
    out.splice(at === -1 ? out.length : at, 0, p);
  }
  return out;
}

export function sortPatientsByPriority(patients: Patient[], manual: string[] | null = null): Patient[] {
  const auto = [...patients].sort((a, b) => {
    const diff = urgencyScore(b) - urgencyScore(a);
    if (Math.abs(diff) > 1e-6) return diff;
    return a.bed.localeCompare(b.bed);
  });
  return manual ? applyManualOrder(auto, manual) : auto;
}

/**
 * Hook returning priority-ordered patients, 1-based rank map by patient ID, and manual-order controls.
 * Guarantees Ward 3D, Flat Ward, and Queue always agree on the #1 patient to see first.
 */
export function usePriorityOrder(patients: Patient[]) {
  const rawOrder = useSyncExternalStore(orderStore.subscribe, orderStore.get, orderStore.getServer);
  const manual = useMemo(() => parseOrder(rawOrder), [rawOrder]);
  const sorted = useMemo(() => sortPatientsByPriority(patients, manual), [patients, manual]);
  const rankById = useMemo(() => {
    const map = new Map<string, number>();
    sorted.forEach((p, idx) => map.set(p.id, idx + 1));
    return map;
  }, [sorted]);

  return {
    sorted,
    topPatient: sorted[0] ?? null,
    rankById,
    manual,
    saveOrder: orderStore.set,
  };
}

export interface HospitalTriageCode {
  code: "L1" | "L2" | "L3" | "—";
  label: string;
  band: RiskBand | null;
  badgeCls: string;
  rank1Bg: string;
  rank1Text: string;
  frameStroke: string;
  dotCls: string;
  pctText: string;
}

/**
 * Hospital-code visual tokens aligned to Canadian hospital acuity tiers + red-only-for-critical (>=80%):
 * - L1 Critical (>=80%): Red — immediate bedside evaluation
 * - L2 Watch (40-80%): Amber — priority reassessment
 * - L3 Stable (<40%): Forest green — routine rounding
 * Always pairs code + numeric rank + percentage so color is never the sole indicator.
 */
export function hospitalTriageCode(probability: number | null | undefined): HospitalTriageCode {
  const band = riskBand(probability);
  if (band === "urgent") {
    return {
      code: "L1",
      label: "Critical",
      band,
      badgeCls: "border border-[#e4aba3] bg-[#fdeceb] text-[#991b1b]",
      rank1Bg: "bg-[#991b1b]",
      rank1Text: "text-[#fffefb]",
      frameStroke: "#991b1b",
      dotCls: "bg-[#b42318]",
      pctText: "text-[#991b1b]",
    };
  }
  if (band === "watch") {
    return {
      code: "L2",
      label: "Watch",
      band,
      badgeCls: "border border-[#e2c683] bg-[#fdf6e3] text-[#7a4600]",
      rank1Bg: "bg-[#9a4a06]",
      rank1Text: "text-[#fffefb]",
      frameStroke: "#9a4a06",
      dotCls: "bg-[#c87d14]",
      pctText: "text-[#7a4600]",
    };
  }
  if (band === "calm") {
    return {
      code: "L3",
      label: "Stable",
      band,
      badgeCls: "border border-[#a8d1b8] bg-[#edf6f0] text-[#194d30]",
      rank1Bg: "bg-[#194d30]",
      rank1Text: "text-[#fffefb]",
      frameStroke: "#194d30",
      dotCls: "bg-[#194d30]",
      pctText: "text-[#194d30]",
    };
  }
  return {
    code: "—",
    label: "Scoring",
    band: null,
    badgeCls: "border border-[#d8d1c5] bg-[#efebe3] text-[#6b5852]",
    rank1Bg: "bg-[#3c241c]",
    rank1Text: "text-[#fffefb]",
    frameStroke: "#3c241c",
    dotCls: "bg-[#8e7b73]",
    pctText: "text-[#6b5852]",
  };
}
