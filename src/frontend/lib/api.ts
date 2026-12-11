"use client";

import { useCallback, useEffect, useState } from "react";
import type { AdmitRequest, Alert, OrderRequest, OrderUpdate, Patient, RiskLevel, TestOrder } from "@/shared/types";
import { ALERT_THRESHOLD, riskLevel } from "@/shared/risk";

/** Matches src/backend/store/seed.ts without importing backend code on the client. */
export const WARD_BEDS = ["4A", "4B", "4C", "4D", "5A", "5B", "5C", "5D"] as const;

const POLL_MS = 2000;
const LAST_SEEN_KEY = "cardio-sentinel:last-seen";

export async function fetchPatients(): Promise<Patient[]> {
  const res = await fetch("/api/patients", { cache: "no-store" });
  if (!res.ok) throw new Error(`GET /api/patients failed (${res.status})`);
  return (await res.json()) as Patient[];
}

export async function fetchPatient(id: string): Promise<Patient | null> {
  const res = await fetch(`/api/patients/${encodeURIComponent(id)}`, { cache: "no-store" });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`GET /api/patients/${id} failed (${res.status})`);
  return (await res.json()) as Patient;
}

export async function admitPatient(req: AdmitRequest): Promise<Patient> {
  const res = await fetch("/api/patients", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(req),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(data?.error ?? `Admit failed (${res.status})`);
  }
  return data as Patient;
}

export async function acknowledgeAlertApi(alertId: string): Promise<Alert> {
  const res = await fetch(`/api/alerts/${encodeURIComponent(alertId)}/ack`, { method: "POST" });
  if (!res.ok) throw new Error(`Ack failed (${res.status})`);
  return (await res.json()) as Alert;
}

/**
 * Acknowledge every open alert of the patient who owns alertId, so one click clears that patient's banner, badge
 * and toasts (a patient can have a red flag and a threshold alert at once). Never throws: a failed acknowledge
 * (say, after a dev-server restart cleared the store) is logged and the board just refreshes.
 */
export async function acknowledgePatientAlerts(patients: Patient[], alertId: string): Promise<string[]> {
  const owner = patients.find((p) => p.alerts.some((a) => a.id === alertId));
  const ids = [...new Set([alertId, ...(owner ? unackedAlerts(owner).map((a) => a.id) : [])])];
  await Promise.all(ids.map((id) => acknowledgeAlertApi(id).catch((e) => console.warn("acknowledge failed", id, e))));
  return ids;
}

/** Order a test for the nurse. Throws with the server's message on failure. */
export async function orderTestApi(patientId: string, req: OrderRequest): Promise<TestOrder> {
  const res = await fetch(`/api/patients/${encodeURIComponent(patientId)}/orders`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(req),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error ?? `Order failed (${res.status})`);
  return data as TestOrder;
}

/** The nurse collected the test, or the clinician cancelled it. */
export async function updateOrderApi(patientId: string, orderId: string, status: OrderUpdate["status"]): Promise<TestOrder> {
  const res = await fetch(`/api/patients/${encodeURIComponent(patientId)}/orders/${encodeURIComponent(orderId)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status } satisfies OrderUpdate),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error ?? `Update failed (${res.status})`);
  return data as TestOrder;
}

/** The nurse has seen the clinician's note. */
export async function markNurseNoteSeenApi(patientId: string, noteId: string): Promise<void> {
  const res = await fetch(`/api/patients/${encodeURIComponent(patientId)}/nurse-notes/${encodeURIComponent(noteId)}`, { method: "POST" });
  if (!res.ok) throw new Error(`Could not mark the note seen (${res.status})`);
}

/** Tests still waiting for the nurse, STAT first, then oldest first. */
export function openOrders(p: Patient): TestOrder[] {
  return (p.orders ?? [])
    .filter((o) => o.status === "ordered")
    .sort((a, b) => (a.priority === b.priority ? (a.orderedAt < b.orderedAt ? -1 : 1) : a.priority === "stat" ? -1 : 1));
}

export function usePatients(onLoaded?: (patients: Patient[]) => void) {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const list = await fetchPatients();
      setPatients(list);
      onLoaded?.(list);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load ward");
    } finally {
      setLoading(false);
    }
  }, [onLoaded]);

  useEffect(() => {
    let cancelled = false;
    const poll = () => {
      fetchPatients()
        .then((list) => {
          if (cancelled) return;
          setPatients(list);
          onLoaded?.(list);
          setError(null);
        })
        .catch((e) => {
          if (!cancelled) setError(e instanceof Error ? e.message : "Could not load ward");
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    };
    poll();
    const id = window.setInterval(poll, POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [onLoaded]);

  return { patients, loading, error, refresh, setPatients };
}

export function usePatient(patientId: string | null) {
  const [patient, setPatient] = useState<Patient | null>(null);
  const [loading, setLoading] = useState(Boolean(patientId));
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!patientId) return;
    try {
      const p = await fetchPatient(patientId);
      setPatient(p);
      setError(p ? null : "Patient not found");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load patient");
    } finally {
      setLoading(false);
    }
  }, [patientId]);

  useEffect(() => {
    if (!patientId) return;
    let cancelled = false;
    const poll = () => {
      fetchPatient(patientId)
        .then((p) => {
          if (cancelled) return;
          setPatient(p);
          setError(p ? null : "Patient not found");
        })
        .catch((e) => {
          if (!cancelled) setError(e instanceof Error ? e.message : "Could not load patient");
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    };
    poll();
    const id = window.setInterval(poll, POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [patientId]);

  return { patient, loading, error, refresh };
}

export function readLastSeen(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(window.localStorage.getItem(LAST_SEEN_KEY) ?? "{}") as Record<string, string>;
  } catch {
    return {};
  }
}

export function writeLastSeen(map: Record<string, string>) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LAST_SEEN_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

export function latestActivityIso(p: Patient): string | null {
  const times: string[] = [];
  const lastRisk = p.riskHistory[p.riskHistory.length - 1];
  if (lastRisk) times.push(lastRisk.at);
  const lastEv = p.events[p.events.length - 1];
  if (lastEv) times.push(lastEv.availableAt);
  const lastRep = p.reports[p.reports.length - 1];
  if (lastRep) times.push(lastRep.submittedAt);
  const lastAl = p.alerts[p.alerts.length - 1];
  if (lastAl) times.push(lastAl.sentAt);
  if (!times.length) return null;
  return times.sort().pop() ?? null;
}

export function unackedAlerts(p: Patient): Alert[] {
  return p.alerts.filter((a) => !a.acknowledgedAt);
}

/** Delta in percentage points between the last two riskHistory points. */
export function recentDeltaPct(p: Patient): number {
  if (p.riskHistory.length < 2) return 0;
  const prev = p.riskHistory[p.riskHistory.length - 2].probability;
  const curr = p.riskHistory[p.riskHistory.length - 1].probability;
  return Math.round((curr - prev) * 1000) / 10;
}

/** Formats 0..1 probability cleanly for both low calibrated values (e.g. 1.3%) and high values (e.g. 71%). */
export function formatPct(probability: number | null | undefined): string {
  if (probability == null) return "—";
  const pct = probability * 100;
  if (pct > 0 && pct < 10) return `${pct.toFixed(1)}%`;
  return `${Math.round(pct)}%`;
}

export function formatClock(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
}

export function isNonCardiacMismatch(p: Patient): boolean {
  const level = riskLevel(p.model?.probability);
  if (level !== "high") return false;
  if (!p.admissionReason.trim()) return false;
  return !/\b(chest|mi|stemi|nstemi|acs|coronary|cardiac|angina|heart attack|myocardial)\b/i.test(p.admissionReason);
}

/**
 * Close to the alert threshold on either side: half to one and a half times it (4.1% to 12.3% with today's 8.2%).
 * A ratio, not "within 10 points": the threshold is 8.2%, so a fixed 10-point band covered almost the whole ward.
 */
export function isNearThreshold(probability: number | null | undefined): boolean {
  if (probability == null) return false;
  const ratio = probability / ALERT_THRESHOLD;
  return ratio >= 0.5 && ratio < 1.5;
}

/**
 * Colour band for the UI. Red is reserved for a patient who may be dying: 80% and up. Yellow from 40%. This is
 * display only; the model's own tiers (shared/risk.ts) still decide alerts.
 */
export type RiskBand = "urgent" | "watch" | "calm";
export function riskBand(probability: number | null | undefined): RiskBand | null {
  if (probability == null) return null;
  return probability >= 0.8 ? "urgent" : probability >= 0.4 ? "watch" : "calm";
}
/** The band as the RiskLevel the older colour code takes (urgent = high, watch = elevated, calm = low). */
export function bandLevel(probability: number | null | undefined): RiskLevel | null {
  const b = riskBand(probability);
  return b === "urgent" ? "high" : b === "watch" ? "elevated" : b === "calm" ? "low" : null;
}

export const TIER_LABEL: Record<RiskLevel, string> = {
  high: "High",
  elevated: "Elevated",
  low: "Low",
};

export function patientTitle(p: Patient): string {
  const demo = [p.age != null ? String(p.age) : null, p.sex].filter(Boolean).join("");
  const rest = demo && p.admissionReason ? `${demo} · ${p.admissionReason}` : p.admissionReason || demo || `Bed ${p.bed}`;
  return p.name ? `${p.name} · ${rest}` : rest;
}
