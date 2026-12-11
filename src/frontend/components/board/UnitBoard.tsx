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
  hasAlert,
}: {
  side: "west" | "east";
  tier: RiskLevel | null;
  empty?: boolean;
  hasAlert?: boolean;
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
      ? "#c83322"
      : tier === "elevated"
      ? "#c6831e"
      : tier === "low"
      ? "#4f8c66"
      : "#8f8e88";
  const sheetFill =
    tier === "high"
      ? "#f6bdb5"
      : tier === "elevated"
      ? "#f8d89c"
      : tier === "low"
      ? "#cfe6d7"
      : "#e8e7e2";
  const sheetStroke =
    tier === "high"
      ? "#c83322"
      : tier === "elevated"
      ? "#cf8d24"
      : tier === "low"
      ? "#6da382"
      : "#b8b6af";

  return (
    <svg className={sizeClass} viewBox="0 0 116 54" aria-hidden="true">
      <g transform={flip}>
        {/* Headboard against outer wall */}
        <rect x="2" y="4" width="8" height="46" rx="3" fill={headFill} />
        {/* Mattress frame */}
        <rect x="10" y="5" width="102" height="44" rx="8" fill="#ffffff" stroke="#c7c4bc" strokeWidth="1.6" />
        {/* Side safety rails */}
        <line x1="20" y1="2.8" x2="62" y2="2.8" stroke="#96948e" strokeWidth="2.4" strokeLinecap="round" />
        <line x1="20" y1="51.2" x2="62" y2="51.2" stroke="#96948e" strokeWidth="2.4" strokeLinecap="round" />
        {/* Pillow */}
        <rect x="16" y="11" width="21" height="32" rx="4.5" fill="#f3f2ee" stroke="#d4d2cb" strokeWidth="1.2" />
        {/* Risk-tinted blanket + folded white sheet cuff */}
        <rect x="42" y="9" width="66" height="36" rx="6" fill={sheetFill} stroke={sheetStroke} strokeWidth="1.3" />
        <rect x="42" y="9" width="9" height="36" rx="2.5" fill="#ffffff" opacity="0.82" />
        {/* Subtle footboard */}
        <rect x="108.5" y="13" width="2.5" height="28" rx="1.2" fill="#d3d1cb" />
        {hasAlert && (
          <>
            <circle cx="98" cy="18" r="6.5" fill="#c83322" opacity="0.22" />
            <circle cx="98" cy="18" r="3.8" fill="#c83322" />
          </>
        )}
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
          className={`group cs-room cs-room--${side} flex min-h-[100px] min-w-0 flex-col justify-between gap-2 rounded-lg border-[1.5px] border-dashed border-stone-300 bg-white/55 px-2.5 py-2 text-left text-stone-500 transition hover:border-blue-600 hover:bg-white/90 hover:text-blue-700 @[460px]:min-h-[112px] @[460px]:px-3 @[460px]:py-2.5`}
        >
          <div className="flex min-w-0 items-center justify-between gap-1.5">
            <span className="rounded bg-stone-200/80 px-1.5 py-0.5 font-mono text-[11px] font-bold text-stone-600">
              {bed}
            </span>
            <span className="text-[11px] font-medium text-stone-400">Open</span>
          </div>
          <div
            className={`flex min-w-0 items-end justify-between gap-2 ${
              side === "east" ? "flex-row-reverse" : ""
            }`}
          >
            <BedSvg side={side} tier={null} empty />
            <span className="shrink-0 rounded-md border border-stone-300/80 bg-white/85 px-2 py-1 text-[11px] font-semibold text-stone-600 transition group-hover:border-blue-600 group-hover:text-blue-700">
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
        ? "bg-[#fff1ef] border-[#ebb2aa]"
        : tier === "elevated"
        ? "bg-[#fef7e8] border-[#e8c780]"
        : "bg-white border-[#c6c3bc]";
    const accentWall =
      side === "west"
        ? tier === "high"
          ? "border-l-[4px] border-l-[#c83322]"
          : tier === "elevated"
          ? "border-l-[4px] border-l-[#c6831e]"
          : tier === "low"
          ? "border-l-[4px] border-l-[#4f8c66]"
          : "border-l-[4px] border-l-stone-400"
        : tier === "high"
        ? "border-r-[4px] border-r-[#c83322]"
        : tier === "elevated"
        ? "border-r-[4px] border-r-[#c6831e]"
        : tier === "low"
        ? "border-r-[4px] border-r-[#4f8c66]"
        : "border-r-[4px] border-r-stone-400";
    const bedBadge =
      tier === "high"
        ? "bg-[#a22417] text-white"
        : tier === "elevated"
        ? "bg-[#8f5600] text-white"
        : "bg-stone-900 text-white";
    const pctColor =
      tier === "high" ? "text-[#a22417]" : tier === "elevated" ? "text-[#864f00]" : "text-stone-900";
    const tierTextColor =
      tier === "high"
        ? "text-[#a22417]"
        : tier === "elevated"
        ? "text-[#864f00]"
        : tier === "low"
        ? "text-[#245c39]"
        : "text-stone-500";

    return (
      <button
        key={bed}
        type="button"
        onClick={() => onSelect?.(p.id)}
        aria-label={`Bed ${bed}, ${p.admissionReason || "inpatient"}, MI risk ${formatPct(p.model?.probability)}`}
        className={`cs-room cs-room--${side} flex min-h-[100px] min-w-0 flex-col justify-between gap-2 rounded-lg border-[1.5px] px-2.5 py-2 text-left transition hover:border-stone-500 hover:shadow-sm @[460px]:min-h-[112px] @[460px]:px-3 @[460px]:py-2.5 ${surface} ${accentWall} ${
          selected ? "ring-2 ring-stone-900 ring-offset-0 shadow-sm" : ""
        }`}
      >
        <div className="flex min-w-0 items-center gap-1.5">
          <span className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[11px] font-bold ${bedBadge}`}>
            {bed}
          </span>
          <span className="min-w-0 flex-1 truncate text-xs font-semibold text-stone-900 @[460px]:text-[13px]">
            {p.age != null ? `${p.age}${p.sex ?? ""} · ` : ""}
            {p.admissionReason || "Admitted"}
          </span>
          {isNew && <span className="h-2 w-2 shrink-0 rounded-full bg-blue-600" title="New update" />}
          {alerts.length > 0 && (
            <span
              className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] font-bold text-white ${
                hasRed ? "bg-[#7f1408]" : "bg-[#c83322]"
              }`}
              title="Unacknowledged alert"
            >
              !
            </span>
          )}
        </div>

        <div
          className={`flex min-w-0 items-end justify-between gap-2 ${
            side === "east" ? "flex-row-reverse" : ""
          }`}
        >
          <BedSvg side={side} tier={tier} hasAlert={alerts.length > 0} />
          <div
            className={`flex shrink-0 flex-col leading-none ${
              side === "east" ? "items-start" : "items-end"
            }`}
          >
            <span
              className={`font-mono text-xl font-bold tracking-tight @[430px]:text-2xl @[540px]:text-[28px] ${pctColor}`}
            >
              {formatPct(p.model?.probability)}
            </span>
            <span className={`mt-1 flex items-center gap-1 text-[10px] font-semibold @[460px]:text-[11px] ${tierTextColor}`}>
              <span>{tier ? TIER_LABEL[tier] : "Scoring"}</span>
              {Math.abs(delta) >= 0.5 && (
                <span className={`font-mono ${delta > 0 ? "text-[#a22417]" : "text-blue-700"}`}>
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
        <h2 className="text-[15px] font-semibold text-stone-900">Ward 4/5</h2>
        <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
          <span className="rounded-full bg-[#fff1ef] px-2.5 py-0.5 text-[#a22417]">{counts.high} High</span>
          <span className="rounded-full bg-[#fef7e8] px-2.5 py-0.5 text-[#864f00]">{counts.elevated} Elevated</span>
          <span className="rounded-full bg-[#eef5f0] px-2.5 py-0.5 text-[#245c39]">{counts.low} Low</span>
          {counts.unscored > 0 && (
            <span className="rounded-full bg-stone-200/80 px-2.5 py-0.5 text-stone-700">{counts.unscored} Scoring…</span>
          )}
        </div>
      </div>

      {/* Compact Architectural 8-bed Floorplan */}
      <div
        role="region"
        aria-label="Ward 4/5 floorplan"
        className="grid min-w-0 grid-cols-[minmax(0,1fr)_38px_minmax(0,1fr)] rounded-xl border-2 border-[#c6c3bc] bg-[#e9e7e1] p-2 @[480px]:grid-cols-[minmax(0,1fr)_46px_minmax(0,1fr)]"
      >
        <div className="grid min-w-0 grid-rows-4 gap-2">{westBeds.map((b) => renderRoom(b, "west"))}</div>

        <div aria-hidden="true" className="relative flex flex-col items-center justify-between py-3">
          <div className="z-10 flex flex-col items-center gap-1 rounded border border-[#c6c3bc] bg-[#f5f4f0] px-1 py-1.5 text-[8px] font-bold tracking-wider text-stone-600 @[480px]:text-[9px]">
            <span className={`h-2 w-2 rounded-full ${openAlertCount > 0 ? "bg-[#c83322]" : "bg-[#4f8c66]"}`} />
            <span>NURSES</span>
          </div>
          <span className="select-none text-[9px] font-semibold tracking-[0.18em] text-stone-500 [writing-mode:vertical-rl] rotate-180 @[480px]:text-[10px]">
            HALLWAY
          </span>
          <span />
        </div>

        <div className="grid min-w-0 grid-rows-4 gap-2">{eastBeds.map((b) => renderRoom(b, "east"))}</div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        {openAlertCount > 0 ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#c83322] px-3 py-1 text-xs font-semibold text-white">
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
            className="h-9 rounded-lg border border-stone-300 bg-white px-3 text-xs font-semibold text-stone-800 hover:bg-stone-50"
          >
            + Admit to {firstOpen}
          </button>
        )}
      </div>
    </div>
  );
}
