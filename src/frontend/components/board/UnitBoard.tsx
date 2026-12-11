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
  openOrders,
} from "@/frontend/lib/api";
import { Ward3DMap } from "./Ward3DMap";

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
            fill="rgba(255,251,249,0.55)"
            stroke="#cbb6ae"
            strokeWidth="1.5"
            strokeDasharray="5 3.5"
          />
          <rect
            x="12"
            y="11"
            width="21"
            height="32"
            rx="4.5"
            fill="none"
            stroke="#d4c1ba"
            strokeWidth="1.2"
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
        <rect x="9" y="5" width="103" height="44" rx="7" fill="#fffbf9" stroke="#dbc8c1" strokeWidth="1.25" />
        {/* Side safety rails */}
        <line x1="20" y1="3" x2="60" y2="3" stroke="#b59d95" strokeWidth="1.8" strokeLinecap="round" />
        <line x1="20" y1="51" x2="60" y2="51" stroke="#b59d95" strokeWidth="1.8" strokeLinecap="round" />
        {/* Pillow */}
        <rect x="15" y="11" width="21" height="32" rx="4" fill="#f7ebe6" stroke="#e4d1ca" strokeWidth="1" />
        {/* Risk-tinted blanket + folded white sheet cuff */}
        <rect x="41" y="9" width="67" height="36" rx="5.5" fill={sheetFill} stroke={sheetStroke} strokeWidth="1" />
        <rect x="41" y="9" width="8" height="36" rx="2" fill="#fffbf9" opacity="0.85" />
        {/* Subtle footboard */}
        <rect x="108.5" y="14" width="2" height="26" rx="1" fill="#e4d1ca" />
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
  const [name, setName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!note.trim() || !bed || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const patient = await admitPatient({ note: note.trim(), bed, name: name.trim() || undefined });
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
      className="fixed inset-0 z-40 grid place-items-center bg-[#3c241c]/35 p-4"
      onClick={onClose}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="admit-title"
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
        className="w-full max-w-xl rounded-2xl border border-[#e8d6cf] bg-[#fffbf9] p-5 shadow-xl"
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 id="admit-title" className="text-base font-semibold text-[#241a17]">
            Admit from admission note
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg px-2 py-1 text-[#6b5852] hover:bg-[#f5e5df]"
          >
            ✕
          </button>
        </div>

        <div className="mb-3 flex flex-col gap-1.5">
          <label htmlFor="admit-bed" className="text-[11px] font-semibold text-[#6b5852]">
            Bed
          </label>
          <select
            id="admit-bed"
            value={bed}
            onChange={(e) => setBed(e.target.value)}
            className="h-10 rounded-lg border border-[#dfcac2] bg-[#fffbf9] px-3 text-sm text-[#241a17]"
          >
            {openBeds.map((b) => (
              <option key={b} value={b}>
                Bed {b}
              </option>
            ))}
          </select>
        </div>

        <div className="mb-3 flex flex-col gap-1.5">
          <label htmlFor="admit-name" className="text-[11px] font-semibold text-[#6b5852]">
            Patient name (optional)
          </label>
          <input
            id="admit-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            placeholder="e.g. Anita Desai"
            className="h-10 rounded-lg border border-[#dfcac2] bg-[#fffbf9] px-3 text-sm text-[#241a17] focus:border-[#8e4a36] focus:outline-none"
          />
        </div>

        <div className="mb-3 flex flex-col gap-1.5">
          <label htmlFor="admit-note" className="text-[11px] font-semibold text-[#6b5852]">
            Free-text admission note
          </label>
          <textarea
            id="admit-note"
            rows={11}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Paste a free-text admission note to extract features and score MI risk…"
            className="w-full rounded-lg border border-[#dfcac2] bg-[#fcf4f0] p-3 font-mono text-[11px] text-[#241a17] focus:border-[#8e4a36] focus:bg-[#fffbf9] focus:outline-none"
          />
        </div>

        {error && (
          <p className="mb-3 rounded-lg bg-[#fdeceb] px-3 py-2 text-[11px] font-medium text-[#b42318]">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-lg border border-[#dfcac2] bg-[#fffbf9] px-4 text-sm font-semibold text-[#3c241c] hover:bg-[#f5e5df]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!note.trim() || !bed || submitting}
            className="h-10 rounded-lg bg-[#8e4a36] px-4 text-sm font-semibold text-[#fffbf9] hover:bg-[#783c2a] disabled:opacity-45"
          >
            {submitting ? "Extracting & scoring…" : "Admit & score"}
          </button>
        </div>
      </form>
    </div>
  );
}

/** An occupied bed: name, reason, risk and badges. Used on the ward map and in the queue. */
export function BedTile({
  patient: p,
  side = "west",
  selected = false,
  isNew = false,
  onSelect,
}: {
  patient: Patient;
  side?: "west" | "east";
  selected?: boolean;
  isNew?: boolean;
  onSelect?: (id: string) => void;
}) {
  const tier = riskLevel(p.model?.probability);
  const delta = recentDeltaPct(p);

  const surface =
    tier === "high"
      ? "bg-[#fff8f7] border-[#e5b3ae]"
      : tier === "elevated"
      ? "bg-[#fffbf2] border-[#e5ce98]"
      : "bg-[#fffbf9] border-[#e4d2ca]";
  const pctColor =
    tier === "high" ? "text-[#b42318]" : tier === "elevated" ? "text-[#9a5b00]" : "text-[#241a17]";
  const tierTextColor =
    tier === "high"
      ? "text-[#b42318]"
      : tier === "elevated"
      ? "text-[#9a5b00]"
      : tier === "low"
      ? "text-[#275e3e]"
      : "text-[#6b5852]";

  return (
    <button
      type="button"
      onClick={() => onSelect?.(p.id)}
      aria-label={`Bed ${p.bed}, ${p.name ? `${p.name}, ` : ""}${p.admissionReason || "inpatient"}, MI risk ${formatPct(p.model?.probability)}`}
      className={`cs-room cs-room--${side} flex w-full flex-col justify-between rounded-md border-[1.5px] px-3 py-2 text-left transition hover:border-[#8e4a36] hover:shadow-sm ${surface} ${
        selected ? "ring-2 ring-[#3c241c] ring-offset-0" : ""
      }`}
    >
      <div className="flex min-w-0 items-center gap-1.5">
        <span className="font-mono text-[11px] font-semibold text-[#6b5852]">{p.bed}</span>
        {p.age != null && (
          <span className="text-[11px] text-[#6b5852]">
            {p.age}
            {p.sex ?? ""}
          </span>
        )}
        <span className="flex-1" />
        {isNew && <span className="h-2 w-2 shrink-0 rounded-full bg-[#8e4a36]" title="New update" />}
        {openOrders(p).length > 0 && (
          <span
            className="shrink-0 rounded-full border border-[#e5ce98] bg-white px-1.5 text-[10px] font-bold text-[#9a5b00]"
            title="Tests waiting for the nurse"
          >
            {openOrders(p).length} test{openOrders(p).length > 1 ? "s" : ""}
          </span>
        )}
      </div>
      <div className="min-w-0">
        <p className="truncate text-[15px] font-semibold leading-tight text-[#241a17]">{p.name ?? `Bed ${p.bed} patient`}</p>
        <p className="truncate text-[13px] leading-tight text-[#4a322a]">{p.admissionReason || "Admitted"}</p>
      </div>
      <div className={`mt-1 flex items-center justify-between gap-2 ${side === "east" ? "flex-row-reverse" : ""}`}>
        <BedSvg side={side} tier={tier} />
        <div className={`flex flex-col leading-tight ${side === "east" ? "items-start" : "items-end"}`}>
          <span className={`font-mono text-2xl font-semibold ${pctColor}`}>
            {formatPct(p.model?.probability)}
          </span>
          <span className={`mt-1 flex items-center gap-1 font-mono font-medium ${tierTextColor}`}>
            <span>{tier ? TIER_LABEL[tier] : "Scoring"}</span>
            {Math.abs(delta) >= 0.5 && (
              <span className={`font-mono ${delta > 0 ? "text-[#b42318]" : "text-[#275e3e]"}`}>
                {delta > 0 ? `↑${delta}` : `↓${Math.abs(delta)}`}
              </span>
            )}
          </span>
        </div>
      </div>
    </button>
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
  const [mode, setMode] = useState<"3d" | "flat">("3d");
  const byBed = new Map(patients.map((p) => [p.bed, p]));
  const westBeds = WARD_BEDS.filter((b) => b.startsWith("4"));
  const eastBeds = WARD_BEDS.filter((b) => b.startsWith("5"));

  const counts = { high: 0, elevated: 0, low: 0, unscored: 0, open: 0 };
  for (const bed of WARD_BEDS) {
    const p = byBed.get(bed);
    if (!p) {
      counts.open++;
    } else {
      const level = riskLevel(p.model?.probability);
      if (level) counts[level]++;
      else counts.unscored++; // admitted, still being scored (or the model service is down): not "Low"
    }
  }

  const renderRoom = (bed: string, side: "west" | "east") => {
    const p = byBed.get(bed);
    if (!p) {
      return (
        <button
          key={bed}
          type="button"
          onClick={() => onAdmitClick?.(bed)}
          aria-label={`Bed ${bed}, open, click to admit from note`}
          className={`group cs-room cs-room--${side} flex min-h-[100px] min-w-0 flex-col justify-between gap-2 rounded-lg border border-dashed border-[#d8c3bb] bg-[#fffbf9]/65 px-3 py-2.5 text-left text-[#7b6760] transition hover:border-[#8e4a36] hover:bg-[#fffbf9] hover:text-[#3e1d13] @[460px]:min-h-[112px]`}
        >
          <div className="flex min-w-0 items-center justify-between gap-1.5">
            <span className="font-mono text-[11px] font-semibold text-[#6b5852]">{bed}</span>
            <span className="font-mono font-medium text-[#9a867f]">Open</span>
          </div>
          <div
            className={`flex min-w-0 items-end justify-between gap-2 ${
              side === "east" ? "flex-row-reverse" : ""
            }`}
          >
            <BedSvg side={side} tier={null} empty />
            <span className="shrink-0 text-[11px] font-medium text-[#6b5852] transition group-hover:text-[#8e4a36]">
              + Admit
            </span>
          </div>
        </button>
      );
    }

    const lastIso = latestActivityIso(p);
    return (
      <BedTile
        key={bed}
        patient={p}
        side={side}
        selected={selectedId === p.id}
        isNew={!!lastIso && (!lastSeen[p.id] || lastIso > lastSeen[p.id])}
        onSelect={onSelect}
      />
    );
  };

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          className="inline-flex rounded-lg border border-[#e8d6cf] bg-[#f5e5df] p-0.5"
          role="group"
          aria-label="Ward view style"
        >
          {(
            [
              ["3d", "3D Ward"],
              ["flat", "Flat"],
            ] as const
          ).map(([v, label]) => (
            <button
              key={v}
              type="button"
              aria-pressed={mode === v}
              onClick={() => setMode(v)}
              className={`rounded-md px-3 py-1 text-xs font-semibold transition ${
                mode === v ? "bg-[#fbdad0] text-[#3e1d13]" : "text-[#6b5852] hover:text-[#241a17]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-[#6b5852]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-[#b42318]" />
            <span className="font-mono font-semibold text-[#241a17]">{counts.high}</span> High
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-[#b54708]" />
            <span className="font-mono font-semibold text-[#241a17]">{counts.elevated}</span> Elevated
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-[#275e3e]" />
            <span className="font-mono font-semibold text-[#241a17]">{counts.low}</span> Low
          </span>
          {counts.unscored > 0 && (
            <span className="text-[#6b5852]">{counts.unscored} Scoring…</span>
          )}
        </div>
      </div>

      {mode === "3d" ? (
        <Ward3DMap
          patients={patients}
          selectedId={selectedId}
          lastSeen={lastSeen}
          onSelect={onSelect}
          onAdmitClick={onAdmitClick}
        />
      ) : (
        /* Compact Architectural 8-bed Flat Floorplan */
        <div
          role="region"
          aria-label="Ward 4/5 floorplan"
          className="grid min-w-0 grid-cols-[minmax(0,1fr)_38px_minmax(0,1fr)] rounded-xl border border-[#e4cfc7] bg-[#f3e3dc] p-2 @[480px]:grid-cols-[minmax(0,1fr)_44px_minmax(0,1fr)]"
        >
          <div className="grid min-w-0 grid-rows-4 gap-2">{westBeds.map((b) => renderRoom(b, "west"))}</div>

          <div aria-hidden="true" />

          <div className="grid min-w-0 grid-rows-4 gap-2">{eastBeds.map((b) => renderRoom(b, "east"))}</div>
        </div>
      )}
    </div>
  );
}
