"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { Alert, Patient } from "@/shared/types";
import { ALERT_THRESHOLD } from "@/shared/risk";
import {
  WARD_BEDS,
  acknowledgePatientAlerts,
  formatPct,
  latestActivityIso,
  readLastSeen,
  unackedAlerts,
  usePatients,
  writeLastSeen,
} from "@/frontend/lib/api";
import { PasteNoteModal, UnitBoard } from "@/frontend/components/board/UnitBoard";
import { RiskQueue } from "@/frontend/components/queue/RiskQueue";
import { PatientDetail } from "@/frontend/components/detail/PatientDetail";

interface ToastItem {
  id: string;
  patientId: string;
  bed: string;
  reason: Alert["reason"];
  message: string;
}

export function ClinicianWorkspace() {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pasteBed, setPasteBed] = useState<string | null>(null);
  const [lastSeen, setLastSeen] = useState<Record<string, string>>(() => readLastSeen());
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const seenAlertIds = useRef<Set<string>>(new Set());
  const initializedAlerts = useRef(false);

  const handlePatientsLoaded = useCallback((list: Patient[]) => {
    const fresh: ToastItem[] = [];
    for (const p of list) {
      for (const a of unackedAlerts(p)) {
        if (!seenAlertIds.current.has(a.id)) {
          seenAlertIds.current.add(a.id);
          if (initializedAlerts.current) {
            fresh.push({ id: a.id, patientId: p.id, bed: p.bed, reason: a.reason, message: a.message });
          }
        }
      }
    }
    if (list.length > 0) initializedAlerts.current = true;
    if (fresh.length > 0) setToasts((prev) => [...prev, ...fresh].slice(-3));
  }, []);

  const { patients, error, refresh } = usePatients(handlePatientsLoaded);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (pasteBed !== null) setPasteBed(null);
        else if (selectedId) setSelectedId(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pasteBed, selectedId]);

  const occupiedBeds = new Set(patients.map((p) => p.bed));
  const openBeds = WARD_BEDS.filter((b) => !occupiedBeds.has(b));
  const selected = selectedId ? patients.find((p) => p.id === selectedId) ?? null : null;

  function selectPatient(id: string | null) {
    setSelectedId(id);
    if (id) {
      const p = patients.find((x) => x.id === id);
      const iso = (p && latestActivityIso(p)) ?? new Date().toISOString();
      const next = { ...lastSeen, [id]: iso };
      setLastSeen(next);
      writeLastSeen(next);
    }
  }

  async function handleAck(alertId: string) {
    const ids = await acknowledgePatientAlerts(patients, alertId);
    setToasts((prev) => prev.filter((t) => !ids.includes(t.id)));
    await refresh();
  }

  return (
    <div className="grid h-screen grid-rows-[58px_1fr] bg-[#f2f1ed] text-[#1e1f21]">
      {/* Slim Top Bar */}
      <header className="flex items-center justify-between gap-4 border-b border-stone-200 bg-white px-5">
        <div className="flex items-center gap-3">
          <span className="grid h-7 w-7 place-items-center rounded-md bg-stone-900 font-mono text-xs font-bold text-white">
            CS
          </span>
          <span className="text-[15px] font-semibold text-stone-900">Cardio Sentinel</span>
          <span className="text-sm text-stone-500">Ward 4/5</span>
          <span className="h-4 w-px bg-stone-200" />
          <span className="font-mono text-xs text-stone-500">Alert ≥ {formatPct(ALERT_THRESHOLD)}</span>
        </div>

        <div className="flex items-center gap-2.5">
          {error && <span className="text-xs font-medium text-red-700">{error}</span>}
          <Link
            href="/nurse"
            className="inline-flex h-10 items-center rounded-lg border border-stone-300 bg-white px-3.5 text-sm font-semibold text-stone-800 hover:bg-stone-50"
          >
            Nurse station
          </Link>
          {patients[0] && (
            <Link
              href={`/tablet/${encodeURIComponent(selected?.id ?? patients[0].id)}`}
              className="inline-flex h-10 items-center rounded-lg border border-stone-300 bg-white px-3.5 text-sm font-semibold text-stone-800 hover:bg-stone-50"
            >
              Patient Tablet
            </Link>
          )}
          <button
            type="button"
            disabled={openBeds.length === 0}
            onClick={() => openBeds[0] && setPasteBed(openBeds[0])}
            className="h-10 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-45"
          >
            + Admit note
          </button>
        </div>
      </header>

      {/* Left: Compact Flat Ward Floorplan | Right: Default "See next" Queue -> Drill-in Detail */}
      <main className="grid min-h-0 grid-cols-1 lg:grid-cols-[minmax(460px,43%)_1fr]">
        <section
          aria-label="Ward floorplan"
          className="min-h-0 overflow-hidden border-b border-stone-200 p-4 lg:border-b-0 lg:border-r"
        >
          <UnitBoard
            patients={patients}
            selectedId={selectedId}
            lastSeen={lastSeen}
            onSelect={(id) => selectPatient(selectedId === id ? null : id)}
            onAdmitClick={(bed) => setPasteBed(bed)}
          />
        </section>

        <section
          aria-label={selected ? "Patient detail" : "Patients to see next"}
          className="min-h-0 overflow-hidden bg-[#f6f5f2]"
        >
          {selected ? (
            <PatientDetail
              key={selected.id}
              patientId={selected.id}
              patient={selected}
              onBack={() => selectPatient(null)}
              onAckAlert={(id) => void handleAck(id)}
            />
          ) : (
            <RiskQueue
              patients={patients}
              lastSeen={lastSeen}
              onSelect={(id) => selectPatient(id)}
              onAckAlert={(id) => void handleAck(id)}
            />
          )}
        </section>
      </main>

      {pasteBed !== null && openBeds.length > 0 && (
        <PasteNoteModal
          openBeds={openBeds}
          initialBed={pasteBed}
          onAdmitted={(p) => {
            void refresh();
            selectPatient(p.id);
          }}
          onClose={() => setPasteBed(null)}
        />
      )}

      {/* Alert Toasts */}
      {toasts.length > 0 && (
        <div role="status" className="fixed bottom-4 right-4 z-50 flex flex-col gap-2">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`flex w-88 items-center gap-3 rounded-xl px-4 py-3 text-sm text-white shadow-lg ${
                t.reason === "red_flag" ? "bg-[#c83322]" : "bg-stone-900"
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="font-semibold">
                  {t.reason === "red_flag" ? "Red flag" : "Alert"} · Bed {t.bed}
                </div>
                <div className="truncate text-xs text-stone-200">{t.message}</div>
              </div>
              <button
                type="button"
                onClick={() => {
                  selectPatient(t.patientId);
                  setToasts((prev) => prev.filter((x) => x.id !== t.id));
                }}
                className="h-8 rounded-md bg-white px-2.5 text-xs font-semibold text-stone-900"
              >
                Open
              </button>
              <button
                type="button"
                aria-label="Dismiss"
                onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
                className="px-1 text-stone-300 hover:text-white"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
