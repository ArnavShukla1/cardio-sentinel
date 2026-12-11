"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from "react";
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

const SPLIT_STORAGE_KEY = "cardio-sentinel:split-pct:v1";
const DEFAULT_SPLIT_PCT = 46;
const MIN_SPLIT_PCT = 30;
const MAX_SPLIT_PCT = 64;
const MIN_LEFT_PX = 340;
const MIN_RIGHT_PX = 360;

const splitListeners = new Set<() => void>();

function clampSplit(pct: number): number {
  return Math.min(MAX_SPLIT_PCT, Math.max(MIN_SPLIT_PCT, Math.round(pct * 10) / 10));
}

function getStoredSplitPct(): number {
  if (typeof window === "undefined") return DEFAULT_SPLIT_PCT;
  try {
    const raw = window.localStorage.getItem(SPLIT_STORAGE_KEY);
    const parsed = raw ? Number(raw) : NaN;
    return Number.isFinite(parsed) ? clampSplit(parsed) : DEFAULT_SPLIT_PCT;
  } catch {
    return DEFAULT_SPLIT_PCT;
  }
}

function setStoredSplitPct(pct: number): void {
  const clamped = clampSplit(pct);
  try {
    window.localStorage.setItem(SPLIT_STORAGE_KEY, String(clamped));
  } catch {
    // ignore storage quota / private mode
  }
  splitListeners.forEach((fn) => fn());
}

function subscribeSplitPct(listener: () => void): () => void {
  splitListeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === SPLIT_STORAGE_KEY) listener();
  };
  if (typeof window !== "undefined") window.addEventListener("storage", onStorage);
  return () => {
    splitListeners.delete(listener);
    if (typeof window !== "undefined") window.removeEventListener("storage", onStorage);
  };
}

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
  const [dragging, setDragging] = useState(false);
  const splitPct = useSyncExternalStore(subscribeSplitPct, getStoredSplitPct, () => DEFAULT_SPLIT_PCT);
  const splitRef = useRef<HTMLElement | null>(null);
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

  function updateSplitFromClientX(clientX: number) {
    const el = splitRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const minPct = Math.max(MIN_SPLIT_PCT, (MIN_LEFT_PX / rect.width) * 100);
    const maxPct = Math.min(MAX_SPLIT_PCT, ((rect.width - MIN_RIGHT_PX) / rect.width) * 100);
    const rawPct = ((clientX - rect.left) / rect.width) * 100;
    const bounded = minPct <= maxPct ? Math.min(maxPct, Math.max(minPct, rawPct)) : DEFAULT_SPLIT_PCT;
    setStoredSplitPct(bounded);
  }

  function onDividerPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    updateSplitFromClientX(e.clientX);
  }

  function onDividerPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (!dragging) return;
    updateSplitFromClientX(e.clientX);
  }

  function onDividerPointerUp(e: ReactPointerEvent<HTMLDivElement>) {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDragging(false);
  }

  function onDividerKeyDown(e: ReactKeyboardEvent<HTMLDivElement>) {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      setStoredSplitPct(splitPct - 3);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      setStoredSplitPct(splitPct + 3);
    } else if (e.key === "Home") {
      e.preventDefault();
      setStoredSplitPct(MIN_SPLIT_PCT);
    } else if (e.key === "End") {
      e.preventDefault();
      setStoredSplitPct(MAX_SPLIT_PCT);
    } else if (e.key === "Enter" || e.key === "0") {
      e.preventDefault();
      setStoredSplitPct(DEFAULT_SPLIT_PCT);
    }
  }

  const splitStyle = { "--split-pct": `${splitPct}%` } as CSSProperties;

  return (
    <div className="flex min-h-dvh w-full flex-col overflow-x-hidden bg-[#fcefea] text-[#241a17] lg:h-dvh lg:overflow-hidden">
      {/* Slim Responsive Top Bar */}
      <header className="flex min-h-[56px] shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#e8d6cf] bg-[#f5e5df] px-4 py-2 sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-[#3c241c] font-mono text-xs font-bold text-[#fffbf9]">
            CS
          </span>
          <span className="truncate text-[15px] font-semibold text-[#241a17]">Cardio Sentinel</span>
          <span className="hidden text-sm text-[#6b5852] sm:inline">Ward 4/5</span>
          <span className="hidden h-4 w-px bg-[#dfcac2] md:inline-block" />
          <span className="hidden font-mono text-xs text-[#6b5852] md:inline">
            Alert ≥ {formatPct(ALERT_THRESHOLD)}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {error && <span className="hidden text-xs font-medium text-[#b42318] sm:inline">{error}</span>}
          {patients[0] && (
            <Link
              href={`/tablet/${encodeURIComponent(selected?.id ?? patients[0].id)}`}
              className="inline-flex h-9 items-center whitespace-nowrap rounded-lg border border-[#dfcac2] bg-[#fffbf9] px-3 text-xs font-semibold text-[#3c241c] transition hover:border-[#cbb0a6] hover:bg-[#fdf5f1] sm:h-10 sm:px-3.5 sm:text-sm"
            >
              Patient Tablet
            </Link>
          )}
          <button
            type="button"
            disabled={openBeds.length === 0}
            onClick={() => openBeds[0] && setPasteBed(openBeds[0])}
            className="h-9 whitespace-nowrap rounded-lg bg-[#8e4a36] px-3.5 text-xs font-semibold text-[#fffbf9] transition hover:bg-[#783c2a] disabled:opacity-45 sm:h-10 sm:px-4 sm:text-sm"
          >
            + Admit note
          </button>
        </div>
      </header>

      {/* Adjustable Split View: Left Ward Floorplan | Drag Handle | Right Queue / Patient Detail */}
      <main
        ref={splitRef}
        style={splitStyle}
        className={`flex min-h-0 min-w-0 flex-1 flex-col lg:flex-row lg:overflow-hidden ${
          dragging ? "select-none cursor-col-resize" : ""
        }`}
      >
        <section
          aria-label="Ward floorplan"
          className="@container min-h-0 min-w-0 border-b border-[#e8d6cf] p-3 sm:p-4 lg:w-[clamp(340px,var(--split-pct),calc(100%-360px))] lg:shrink-0 lg:overflow-y-auto lg:border-b-0"
        >
          <UnitBoard
            patients={patients}
            selectedId={selectedId}
            lastSeen={lastSeen}
            onSelect={(id) => selectPatient(selectedId === id ? null : id)}
            onAdmitClick={(bed) => setPasteBed(bed)}
          />
        </section>

        {/* Accessible Desktop Split Handle */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize ward map and patient panel"
          aria-valuemin={MIN_SPLIT_PCT}
          aria-valuemax={MAX_SPLIT_PCT}
          aria-valuenow={Math.round(splitPct)}
          tabIndex={0}
          title="Drag to resize panels (double-click to reset)"
          onPointerDown={onDividerPointerDown}
          onPointerMove={onDividerPointerMove}
          onPointerUp={onDividerPointerUp}
          onPointerCancel={onDividerPointerUp}
          onDoubleClick={() => setStoredSplitPct(DEFAULT_SPLIT_PCT)}
          onKeyDown={onDividerKeyDown}
          className={`group relative hidden w-2 shrink-0 cursor-col-resize touch-none items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#8e4a36] lg:flex ${
            dragging ? "bg-[#e8d0c7]/70" : "bg-transparent hover:bg-[#f2dfd8]/80"
          }`}
        >
          <span aria-hidden="true" className="h-full w-px bg-[#e8d6cf]" />
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute h-8 w-1 rounded-full transition-opacity ${
              dragging
                ? "bg-[#8e4a36] opacity-100"
                : "bg-[#b89a90] opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"
            }`}
          />
        </div>

        <section
          aria-label={selected ? "Patient detail" : "Patients to see next"}
          className="@container min-h-0 min-w-0 flex-1 bg-[#fdf5f1] lg:overflow-hidden"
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
                  {t.reason === "red_flag" ? "Red flag" : t.reason === "clinical_concern" ? "Clinical concern" : "Alert"} · Bed {t.bed}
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
