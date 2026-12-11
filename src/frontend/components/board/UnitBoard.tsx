"use client";

import { useState } from "react";
import type { Patient, RiskLevel } from "@/shared/types";
import {
  WARD_BEDS,
  admitPatient,
  formatPct,
  recentDeltaPct,
  openOrders,
  unackedAlerts,
  bandLevel,
  riskBand,
} from "@/frontend/lib/api";
import { Ward3DMap } from "./Ward3DMap";
import { IsoWardTile } from "./IsoWardTile";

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
        <rect x="9" y="5" width="103" height="44" rx="7" fill="#fffefb" stroke="#dbc8c1" strokeWidth="1.25" />
        {/* Side safety rails */}
        <line x1="20" y1="3" x2="60" y2="3" stroke="#b59d95" strokeWidth="1.8" strokeLinecap="round" />
        <line x1="20" y1="51" x2="60" y2="51" stroke="#b59d95" strokeWidth="1.8" strokeLinecap="round" />
        {/* Pillow */}
        <rect x="15" y="11" width="21" height="32" rx="4" fill="#f7ebe6" stroke="#e4d1ca" strokeWidth="1" />
        {/* Risk-tinted blanket + folded white sheet cuff */}
        <rect x="41" y="9" width="67" height="36" rx="5.5" fill={sheetFill} stroke={sheetStroke} strokeWidth="1" />
        <rect x="41" y="9" width="8" height="36" rx="2" fill="#fffefb" opacity="0.85" />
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
        className="w-full max-w-xl rounded-2xl border border-[#e3ddd3] bg-[#fffefb] p-5 shadow-xl"
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 id="admit-title" className="text-base font-semibold text-[#241a17]">
            Admit from admission note
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg px-2 py-1 text-[#6b5852] hover:bg-[#efebe3]"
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
            className="h-10 rounded-lg border border-[#d8d1c5] bg-[#fffefb] px-3 text-sm text-[#241a17]"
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
            className="h-10 rounded-lg border border-[#d8d1c5] bg-[#fffefb] px-3 text-sm text-[#241a17] focus:border-[#3c241c] focus:outline-none"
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
            className="w-full rounded-lg border border-[#d8d1c5] bg-[#f8f5ef] p-3 font-mono text-[11px] text-[#241a17] focus:border-[#3c241c] focus:bg-[#fffefb] focus:outline-none"
          />
        </div>

        {error && (
          <p className="mb-3 rounded-lg bg-[#fdf3e0] px-3 py-2 text-[11px] font-medium text-[#9a5b00]">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-lg border border-[#d8d1c5] bg-[#fffefb] px-4 text-sm font-semibold text-[#3c241c] hover:bg-[#efebe3]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!note.trim() || !bed || submitting}
            className="h-10 rounded-lg bg-[#3c241c] px-4 text-sm font-semibold text-[#fffefb] hover:bg-[#24140f] disabled:opacity-45"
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
  onSelect,
}: {
  patient: Patient;
  side?: "west" | "east";
  selected?: boolean;
  onSelect?: (id: string) => void;
}) {
  const delta = recentDeltaPct(p);

  // Tile colour by score: red from 80%, yellow from 40%, white below. Pulses only when >80% with an unacknowledged alert.
  const band = riskBand(p.model?.probability) ?? "calm";
  const alerting = (p.model?.probability ?? 0) > 0.8 && unackedAlerts(p).length > 0;
  const surface =
    band === "urgent"
      ? "bg-[#f8d3cc] border-[#d77a6d] [--flash:#e8796a]"
      : band === "watch"
      ? "bg-[#fbe7bd] border-[#d6ad57] [--flash:#f19a8c]"
      : "bg-[#fffefb] border-[#ddd7cc] [--flash:#f19a8c]";
  const pctColor = band === "urgent" ? "text-[#b42318]" : band === "watch" ? "text-[#7a4600]" : "text-[#241a17]";

  return (
    <button
      type="button"
      onClick={() => onSelect?.(p.id)}
      aria-label={`Bed ${p.bed}, ${p.name ? `${p.name}, ` : ""}${p.admissionReason || "inpatient"}, MI risk ${formatPct(p.model?.probability)}`}
      className={`cs-room cs-room--${side} flex w-full flex-col justify-between rounded-md border-[1.5px] px-3 py-2 text-left transition hover:border-[#3c241c] hover:shadow-sm ${surface} ${
        alerting ? "tile-flash" : ""
      } ${
        selected ? "ring-2 ring-[#3c241c] ring-offset-0" : ""
      }`}
    >
      <div className="flex min-w-0 items-center gap-1.5">
        <span
          className="shrink-0 rounded bg-[#3c241c]/10 px-1.5 py-0.5 font-mono text-[12px] font-bold text-[#3c241c]"
        >
          {p.bed}
        </span>
        <span className="min-w-0 truncate text-[12px] text-[#4a322a]">
          {p.name && <b className="font-bold text-[#241a17]">{p.name}</b>}
          {p.name && p.age != null && " · "}
          {p.age != null && `${p.age}${p.sex ?? ""}`}
        </span>
        <span className="flex-1" />
        {openOrders(p).length > 0 && (
          <span
            className="shrink-0 rounded-full border border-[#e5ce98] bg-white px-1.5 text-[10px] font-bold text-[#9a5b00]"
            title="Tests waiting for the nurse"
          >
            {openOrders(p).length} test{openOrders(p).length > 1 ? "s" : ""}
          </span>
        )}
      </div>
      <p className={`mt-1.5 line-clamp-2 min-w-0 text-[18px] font-semibold leading-snug tracking-tight text-[#241a17]`}>
        {p.admissionReason || "Admitted"}
      </p>
      <div className={`mt-1 flex items-center justify-between gap-2 ${side === "east" ? "flex-row-reverse" : ""}`}>
        <BedSvg side={side} tier={bandLevel(p.model?.probability)} />
        <div className={`flex flex-col leading-tight ${side === "east" ? "items-start" : "items-end"}`}>
          <span className={`font-mono text-2xl font-semibold ${pctColor}`}>
            {formatPct(p.model?.probability)}
          </span>
          {Math.abs(delta) >= 0.5 && (
            <span className={`mt-1 font-mono font-medium ${delta > 0 ? "text-[#9a5b00]" : "text-[#275e3e]"}`}>
              {delta > 0 ? `↑${delta}` : `↓${Math.abs(delta)}`}
            </span>
          )}
        </div>
      </div>
    </button>
  );
}

function IsoCubeIcon({ active }: { active: boolean }) {
  if (active) {
    return (
      <svg className="h-[18px] w-[18px] shrink-0" viewBox="0 0 24 24" aria-hidden="true">
        {/* Top sunlit face */}
        <polygon
          points="12,3 20.5,7.8 12,12.6 3.5,7.8"
          fill="#d6c2b6"
          stroke="#241a17"
          strokeWidth="1.35"
          strokeLinejoin="round"
        />
        {/* Left shaded face */}
        <polygon
          points="3.5,7.8 12,12.6 12,21.2 3.5,16.4"
          fill="#6e564d"
          stroke="#241a17"
          strokeWidth="1.35"
          strokeLinejoin="round"
        />
        {/* Right deep face */}
        <polygon
          points="12,12.6 20.5,7.8 20.5,16.4 12,21.2"
          fill="#3c241c"
          stroke="#241a17"
          strokeWidth="1.35"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return (
    <svg className="h-[18px] w-[18px] shrink-0" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <polygon
        points="12,3 20.5,7.8 12,12.6 3.5,7.8"
        fill="#efebe3"
        stroke="#6b5852"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <polygon
        points="3.5,7.8 12,12.6 12,21.2 3.5,16.4"
        fill="#fffefb"
        stroke="#6b5852"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <polygon
        points="12,12.6 20.5,7.8 20.5,16.4 12,21.2"
        fill="#efe0d9"
        stroke="#6b5852"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Compact, realistic flat 8-bed architectural ward floorplan (4A–4D | Hallway | 5A–5D). */
export function UnitBoard({
  patients = [],
  selectedId = null,
  onSelect,
  onAdmitClick,
}: {
  patients?: Patient[];
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  onAdmitClick?: (bed: string) => void;
}) {
  const [mode, setMode] = useState<"3d" | "flat">("3d");
  const byBed = new Map(patients.map((p) => [p.bed, p]));

  const counts = { high: 0, elevated: 0, low: 0, unscored: 0, open: 0 };
  for (const bed of WARD_BEDS) {
    const p = byBed.get(bed);
    if (!p) {
      counts.open++;
    } else {
      const level = bandLevel(p.model?.probability);
      if (level) counts[level]++;
      else counts.unscored++; // admitted, still being scored (or the model service is down): not "Low"
    }
  }

  const riskSummary = (
    <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-[#6b5852]">
      <span className="inline-flex items-center gap-1.5" title="Hospital Code L1 Critical: MI risk 80% or higher">
        <span className="h-2 w-2 rounded-full bg-[#b42318]" />
        <span className="font-mono font-semibold text-[#241a17]">{counts.high}</span> L1 ≥80%
      </span>
      <span className="inline-flex items-center gap-1.5" title="Hospital Code L2 Watch: MI risk 40% to 80%">
        <span className="h-2 w-2 rounded-full bg-[#c87d14]" />
        <span className="font-mono font-semibold text-[#241a17]">{counts.elevated}</span> L2 40–80%
      </span>
      <span className="inline-flex items-center gap-1.5" title="Hospital Code L3 Stable: MI risk below 40%">
        <span className="h-2 w-2 rounded-full bg-[#194d30]" />
        <span className="font-mono font-semibold text-[#241a17]">{counts.low}</span> L3 &lt;40%
      </span>
      {counts.unscored > 0 && <span className="text-[#6b5852]">{counts.unscored} Scoring…</span>}
    </div>
  );

  const cubeToggle = (
    <button
      type="button"
      aria-pressed={mode === "3d"}
      title={mode === "3d" ? "Switch to flat ward view" : "Switch to 3D isometric ward view"}
      onClick={() => setMode((m) => (m === "3d" ? "flat" : "3d"))}
      className={`inline-flex h-9 items-center gap-2 rounded-xl border px-3.5 text-xs font-semibold transition-all active:translate-y-[1px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3c241c] ${
        mode === "3d"
          ? "border-[#cbb6aa] bg-[#ede1d8] text-[#241a17] shadow-[0_2.5px_0_#cbb6aa] hover:bg-[#e5d6cb] active:shadow-[0_1px_0_#cbb6aa]"
          : "border-[#d8d1c5] bg-[#fffefb] text-[#4a322a] shadow-[0_2.5px_0_#ddd7cc] hover:border-[#cbb0a6] hover:bg-[#efebe3] active:shadow-[0_1px_0_#ddd7cc]"
      }`}
    >
      <IsoCubeIcon active={mode === "3d"} />
      <span>3D</span>
    </button>
  );

  if (mode === "3d") {
    return (
      <IsoWardTile
        patients={patients}
        selectedId={selectedId}
        onSelect={onSelect}
        onAdmitClick={onAdmitClick}
        topRightHud={
          <div className="flex flex-wrap items-center justify-end gap-2.5">
            <div className="hidden items-center rounded-xl border border-[#e3ddd3] bg-[#fffefb]/90 px-3 py-2 backdrop-blur-sm sm:flex">
              {riskSummary}
            </div>
            {cubeToggle}
          </div>
        }
      />
    );
  }

  return (
    <div className="mx-auto flex max-w-5xl min-w-0 flex-col gap-3 p-3 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          {cubeToggle}
          <h2 className="text-sm font-semibold text-[#241a17]">Ward</h2>
        </div>
        {riskSummary}
      </div>

      <Ward3DMap
        patients={patients}
        selectedId={selectedId}
        onSelect={onSelect}
        onAdmitClick={onAdmitClick}
      />
    </div>
  );
}
