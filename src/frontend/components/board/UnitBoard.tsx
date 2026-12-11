"use client";

import { useState } from "react";
import type { Patient, RiskLevel } from "@/shared/types";
import { riskLevel } from "@/shared/risk";
import {
  TIER_LABEL,
  WARD_BEDS,
  admitPatient,
  formatPct,
  latestActivityIso,
  recentDeltaPct,
  unackedAlerts,
} from "@/frontend/lib/api";

function BedSvg({
  side,
  tier,
  empty,
}: {
  side: "west" | "east";
  tier: RiskLevel | null;
  empty?: boolean;
}) {
  const flip = side === "east" ? "scale(-1 1) translate(-116 0)" : undefined;
  const sizeClass =
    "h-[38px] w-[82px] shrink-0 @[430px]:h-[46px] @[430px]:w-[98px] @[540px]:h-[52px] @[540px]:w-[112px]";

  if (empty) {
    return (
      <svg className={sizeClass} viewBox="0 0 116 54" aria-hidden="true">
        <g transform={flip}>
          <rect
            x="4"
            y="5"
            width="108"
            height="44"
            rx="8"
            fill="rgba(255,255,255,0.45)"
            stroke="#bbb9b2"
            strokeWidth="1.6"
            strokeDasharray="5 3.5"
          />
          <rect
            x="12"
            y="11"
            width="21"
            height="32"
            rx="4.5"
            fill="none"
            stroke="#c4c2bb"
            strokeWidth="1.3"
          />
        </g>
      </svg>
    );
  }

  const headFill =
    tier === "high"
      ? "#b42318"
      : tier === "elevated"
      ? "#b54708"
      : tier === "low"
      ? "#3d6b52"
      : "#a8a29e";
  const sheetFill =
    tier === "high"
      ? "#f9dcd9"
      : tier === "elevated"
      ? "#f9e7c8"
      : tier === "low"
      ? "#dcece2"
      : "#eeede8";
  const sheetStroke =
    tier === "high"
      ? "#e3a9a2"
      : tier === "elevated"
      ? "#dfc08b"
      : tier === "low"
      ? "#a4c7b2"
      : "#d4d2cb";

  return (
    <svg className={sizeClass} viewBox="0 0 116 54" aria-hidden="true">
      <g transform={flip}>
        {/* Headboard against outer wall */}
        <rect x="2" y="5" width="6" height="44" rx="2.5" fill={headFill} />
        {/* Mattress frame */}
        <rect x="9" y="5" width="103" height="44" rx="7" fill="#ffffff" stroke="#d4d2cb" strokeWidth="1.25" />
        {/* Side safety rails */}
        <line x1="20" y1="3" x2="60" y2="3" stroke="#a8a59e" strokeWidth="1.8" strokeLinecap="round" />
        <line x1="20" y1="51" x2="60" y2="51" stroke="#a8a59e" strokeWidth="1.8" strokeLinecap="round" />
        {/* Pillow */}
        <rect x="15" y="11" width="21" height="32" rx="4" fill="#f5f4f0" stroke="#dddbd5" strokeWidth="1" />
        {/* Risk-tinted blanket + folded white sheet cuff */}
        <rect x="41" y="9" width="67" height="36" rx="5.5" fill={sheetFill} stroke={sheetStroke} strokeWidth="1" />
        <rect x="41" y="9" width="8" height="36" rx="2" fill="#ffffff" opacity="0.85" />
        {/* Subtle footboard */}
        <rect x="108.5" y="14" width="2" height="26" rx="1" fill="#dddbd5" />
      </g>
    </svg>
  );
}

export function PasteNoteModal({
  openBeds,
  initialBed,
  onAdmitted,
  onClose,
}: {
  openBeds: string[];
  initialBed?: string;
  onAdmitted: (p: Patient) => void;
  onClose: () => void;
}) {
  const [bed, setBed] = useState(initialBed && openBeds.includes(initialBed) ? initialBed : openBeds[0] ?? "");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!note.trim() || !bed || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const patient = await admitPatient({ note: note.trim(), bed });
      onAdmitted(patient);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not admit patient");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-40 grid place-items-center bg-stone-900/35 p-4"
      onClick={onClose}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="admit-title"
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
        className="w-full max-w-xl rounded-2xl bg-white p-5 shadow-xl"
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 id="admit-title" className="text-base font-semibold text-stone-900">
            Admit from admission note
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg px-2 py-1 text-stone-500 hover:bg-stone-100"
          >
            ✕
          </button>
        </div>

        <div className="mb-3 flex flex-col gap-1.5">
          <label htmlFor="admit-bed" className="text-xs font-semibold text-stone-600">
            Bed
          </label>
          <select
            id="admit-bed"
            value={bed}
            onChange={(e) => setBed(e.target.value)}
            className="h-10 rounded-lg border border-stone-300 bg-white px-3 text-sm text-stone-900"
          >
            {openBeds.map((b) => (
              <option key={b} value={b}>
                Bed {b}
              </option>
            ))}
          </select>
        </div>

        <div className="mb-3 flex flex-col gap-1.5">
          <label htmlFor="admit-note" className="text-xs font-semibold text-stone-600">
            Free-text admission note
          </label>
          <textarea
            id="admit-note"
            rows={11}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Paste a free-text admission note to extract features and score MI risk…"
            className="w-full rounded-lg border border-stone-300 bg-white p-3 font-mono text-xs text-stone-900 focus:border-blue-600 focus:outline-none"
          />
        </div>

        {error && (
          <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-lg border border-stone-300 bg-white px-4 text-sm font-semibold text-stone-800 hover:bg-stone-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!note.trim() || !bed || submitting}
            className="h-10 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-45"
          >
            {submitting ? "Extracting & scoring…" : "Admit & score"}
          </button>
        </div>
      </form>
    </div>
  );
}

/** Compact, realistic flat 8-bed architectural ward floorplan (4A–4D | Hallway | 5A–5D). */
export function UnitBoard({
  patients = [],
  selectedId = null,
  lastSeen = {},
  onSelect,
  onAdmitClick,
}: {
  patients?: Patient[];
  selectedId?: string | null;
  lastSeen?: Record<string, string>;
  onSelect?: (id: string) => void;
  onAdmitClick?: (bed: string) => void;
}) {
  const byBed = new Map(patients.map((p) => [p.bed, p]));
  const westBeds = WARD_BEDS.filter((b) => b.startsWith("4"));
  const eastBeds = WARD_BEDS.filter((b) => b.startsWith("5"));

  const counts = { high: 0, elevated: 0, low: 0, unscored: 0, open: 0 };
  let openAlertCount = 0;
  for (const bed of WARD_BEDS) {
    const p = byBed.get(bed);
    if (!p) {
      counts.open++;
    } else {
      const level = riskLevel(p.model?.probability);
      if (level) counts[level]++;
      else counts.unscored++; // admitted, still being scored (or the model service is down): not "Low"
      openAlertCount += unackedAlerts(p).length;
    }
  }
  const firstOpen = WARD_BEDS.find((b) => !byBed.has(b));

  const renderRoom = (bed: string, side: "west" | "east") => {
    const p = byBed.get(bed);
    if (!p) {
      return (
        <button
          key={bed}
          type="button"
          onClick={() => onAdmitClick?.(bed)}
          aria-label={`Bed ${bed}, open, click to admit from note`}
          className={`group cs-room cs-room--${side} flex min-h-[100px] min-w-0 flex-col justify-between gap-2 rounded-lg border border-dashed border-stone-300/90 bg-white/55 px-3 py-2.5 text-left text-stone-500 transition hover:border-stone-500 hover:bg-white hover:text-stone-900 @[460px]:min-h-[112px]`}
        >
          <div className="flex min-w-0 items-center justify-between gap-1.5">
            <span className="font-mono text-xs font-semibold text-stone-500">{bed}</span>
            <span className="text-[11px] font-medium text-stone-400">Open</span>
          </div>
          <div
            className={`flex min-w-0 items-end justify-between gap-2 ${
              side === "east" ? "flex-row-reverse" : ""
            }`}
          >
            <BedSvg side={side} tier={null} empty />
            <span className="shrink-0 text-xs font-medium text-stone-500 transition group-hover:text-stone-900">
              + Admit
            </span>
          </div>
        </button>
      );
    }

    const tier = riskLevel(p.model?.probability);
    const alerts = unackedAlerts(p);
    const hasRed = alerts.some((a) => a.reason === "red_flag");
    const lastIso = latestActivityIso(p);
    const isNew = !!lastIso && (!lastSeen[p.id] || lastIso > lastSeen[p.id]);
    const delta = recentDeltaPct(p);
    const selected = selectedId === p.id;

    const surface =
      tier === "high"
        ? "bg-[#fef7f6] border-[#e6c4be]"
        : tier === "elevated"
        ? "bg-[#fefbf3] border-[#e7d4ab]"
        : "bg-white border-stone-300/80";
    const pctColor =
      tier === "high" ? "text-[#b42318]" : tier === "elevated" ? "text-[#9a5b00]" : "text-stone-900";
    const tierTextColor =
      tier === "high"
        ? "text-[#b42318]"
        : tier === "elevated"
        ? "text-[#9a5b00]"
        : tier === "low"
        ? "text-[#2d6344]"
        : "text-stone-500";

    return (
      <button
        key={bed}
        type="button"
        onClick={() => onSelect?.(p.id)}
        aria-label={`Bed ${bed}, ${p.admissionReason || "inpatient"}, MI risk ${formatPct(p.model?.probability)}`}
        className={`cs-room cs-room--${side} flex min-h-[100px] min-w-0 flex-col justify-between gap-2 rounded-lg border px-3 py-2.5 text-left transition hover:border-stone-400 @[460px]:min-h-[112px] ${surface} ${
          selected ? "border-stone-900 ring-1 ring-stone-900" : ""
        }`}
      >
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="shrink-0 rounded bg-stone-900/[0.06] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-stone-700">
            {bed}
          </span>
          <span className="min-w-0 flex-1 truncate text-xs font-medium text-stone-900 @[460px]:text-[13px]">
            {p.age != null ? `${p.age}${p.sex ?? ""} · ` : ""}
            {p.admissionReason || "Admitted"}
          </span>
          {isNew && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600" title="New update" />}
          {alerts.length > 0 && (
            <span
              className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-tight ${
                hasRed
                  ? "bg-[#7f1408] text-white"
                  : "bg-[#b42318] text-white"
              }`}
              title="Unacknowledged alert"
            >
              ALERT
            </span>
          )}
        </div>

        <div
          className={`flex min-w-0 items-end justify-between gap-2 ${
            side === "east" ? "flex-row-reverse" : ""
          }`}
        >
          <BedSvg side={side} tier={tier} />
          <div
            className={`flex shrink-0 flex-col leading-none ${
              side === "east" ? "items-start" : "items-end"
            }`}
          >
            <span
              className={`font-mono text-xl font-semibold tracking-tight @[430px]:text-2xl @[540px]:text-[26px] ${pctColor}`}
            >
              {formatPct(p.model?.probability)}
            </span>
            <span className={`mt-1 flex items-center gap-1 text-[11px] font-medium ${tierTextColor}`}>
              <span>{tier ? TIER_LABEL[tier] : "Scoring"}</span>
              {Math.abs(delta) >= 0.5 && (
                <span className={`font-mono ${delta > 0 ? "text-[#b42318]" : "text-blue-700"}`}>
                  {delta > 0 ? `↑${delta}` : `↓${Math.abs(delta)}`}
                </span>
              )}
            </span>
          </div>
        </div>
      </button>
    );
  };

  return (
    <div className="flex min-w-0 flex-col gap-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold tracking-tight text-stone-900">Ward 4/5</h2>
        <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-stone-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-[#b42318]" />
            <span className="font-mono font-semibold text-stone-900">{counts.high}</span> High
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-[#b54708]" />
            <span className="font-mono font-semibold text-stone-900">{counts.elevated}</span> Elevated
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-[#3d6b52]" />
            <span className="font-mono font-semibold text-stone-900">{counts.low}</span> Low
          </span>
          {counts.unscored > 0 && (
            <span className="text-stone-500">{counts.unscored} Scoring…</span>
          )}
        </div>
      </div>

      {/* Compact Architectural 8-bed Floorplan */}
      <div
        role="region"
        aria-label="Ward 4/5 floorplan"
        className="grid min-w-0 grid-cols-[minmax(0,1fr)_38px_minmax(0,1fr)] rounded-xl border border-stone-300/90 bg-[#eae8e2] p-2 @[480px]:grid-cols-[minmax(0,1fr)_44px_minmax(0,1fr)]"
      >
        <div className="grid min-w-0 grid-rows-4 gap-2">{westBeds.map((b) => renderRoom(b, "west"))}</div>

        <div aria-hidden="true" className="relative flex flex-col items-center justify-between py-3">
          <div className="z-10 flex flex-col items-center gap-1 rounded border border-stone-300/80 bg-[#f6f5f2] px-1 py-1.5 text-[8px] font-semibold tracking-wider text-stone-600 @[480px]:text-[9px]">
            <span className={`h-1.5 w-1.5 rounded-full ${openAlertCount > 0 ? "bg-[#b42318]" : "bg-[#3d6b52]"}`} />
            <span>NURSES</span>
          </div>
          <span className="select-none text-[9px] font-medium tracking-[0.2em] text-stone-400 [writing-mode:vertical-rl] rotate-180 @[480px]:text-[10px]">
            HALLWAY
          </span>
          <span />
        </div>

        <div className="grid min-w-0 grid-rows-4 gap-2">{eastBeds.map((b) => renderRoom(b, "east"))}</div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        {openAlertCount > 0 ? (
          <span className="text-xs font-semibold text-[#b42318]">
            {openAlertCount} unacknowledged alert{openAlertCount > 1 ? "s" : ""}
          </span>
        ) : (
          <span className="text-xs font-medium text-stone-500">
            {WARD_BEDS.length - counts.open}/{WARD_BEDS.length} beds occupied
          </span>
        )}

        {firstOpen && (
          <button
            type="button"
            onClick={() => onAdmitClick?.(firstOpen)}
            className="h-9 rounded-lg border border-stone-300 bg-white px-3 text-xs font-semibold text-stone-800 transition hover:border-stone-400 hover:bg-stone-50"
          >
            + Admit to {firstOpen}
          </button>
        )}
      </div>
    </div>
  );
}
