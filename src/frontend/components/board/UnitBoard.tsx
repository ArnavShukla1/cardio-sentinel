"use client";

import { useState } from "react";
import type { Patient, RiskLevel } from "@/shared/types";
import { riskLevel } from "@/shared/risk";
import {
  WARD_BEDS,
  admitPatient,
  formatPct,
  latestActivityIso,
  recentDeltaPct,
  openOrders,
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
  const flip = side === "east" ? "scale(-1 1) translate(-72 0)" : undefined;
  if (empty) {
    return (
      <svg className="h-[34px] w-[72px] shrink-0" viewBox="0 0 72 34" aria-hidden="true">
        <g transform={flip}>
          <rect x="2" y="3" width="68" height="28" rx="5" fill="none" stroke="#b8b6af" strokeWidth="1.4" strokeDasharray="4 3" />
          <rect x="7" y="7" width="12" height="20" rx="2.5" fill="none" stroke="#b8b6af" strokeWidth="1" />
        </g>
      </svg>
    );
  }
  const headFill = tier === "high" ? "#c83322" : tier === "elevated" ? "#c6831e" : "#8f8e88";
  const sheetFill = tier === "high" ? "#f6c2ba" : tier === "elevated" ? "#f9dfac" : "#dcebe1";
  const sheetStroke = tier === "high" ? "#c83322" : tier === "elevated" ? "#d4962a" : "#8fb89d";
  return (
    <svg className="h-[34px] w-[72px] shrink-0" viewBox="0 0 72 34" aria-hidden="true">
      <g transform={flip}>
        <rect x="1" y="3" width="5" height="28" rx="2" fill={headFill} />
        <rect x="6" y="4" width="64" height="26" rx="5" fill="#ffffff" stroke="#c9c7c1" strokeWidth="1.4" />
        <line x1="14" y1="2.5" x2="39" y2="2.5" stroke="#9c9b97" strokeWidth="1.8" strokeLinecap="round" />
        <line x1="14" y1="31.5" x2="39" y2="31.5" stroke="#9c9b97" strokeWidth="1.8" strokeLinecap="round" />
        <rect x="9" y="7" width="12" height="20" rx="2.5" fill="#f1f0ec" stroke="#d3d1cb" strokeWidth="1" />
        <rect x="24" y="6" width="44" height="22" rx="3.5" fill={sheetFill} stroke={sheetStroke} strokeWidth="1" />
        <rect x="24" y="6" width="5" height="22" rx="1.5" fill="#ffffff" opacity="0.7" />
        {hasAlert && <circle cx="63" cy="10" r="3" fill="#c83322" />}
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
          <label htmlFor="admit-name" className="text-xs font-semibold text-stone-600">
            Patient name (optional)
          </label>
          <input
            id="admit-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            placeholder="e.g. Anita Desai"
            className="h-10 rounded-lg border border-stone-300 bg-white px-3 text-sm text-stone-900 focus:border-blue-600 focus:outline-none"
          />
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
          className={`cs-room cs-room--${side} flex flex-col justify-between rounded-md border-[1.5px] border-dashed border-stone-300 bg-white/60 px-3 py-2 text-left text-stone-500 transition hover:border-blue-600 hover:text-blue-700`}
        >
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs font-semibold">{bed}</span>
            <span className="text-xs">Open</span>
          </div>
          <div className={`mt-1 flex items-center justify-between gap-2 ${side === "east" ? "flex-row-reverse" : ""}`}>
            <BedSvg side={side} tier={null} empty />
            <span className="text-xs font-semibold">+ Admit</span>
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
        ? "bg-[#fff1ef] border-[#efb8b0]"
        : tier === "elevated"
        ? "bg-[#fef7e8] border-[#edd095]"
        : "bg-white border-[#c6c3bc]";
    const pctColor =
      tier === "high" ? "text-[#a22417]" : tier === "elevated" ? "text-[#864f00]" : "text-stone-900";

    return (
      <button
        key={bed}
        type="button"
        onClick={() => onSelect?.(p.id)}
        aria-label={`Bed ${bed}, ${p.name ? `${p.name}, ` : ""}${p.admissionReason || "inpatient"}, MI risk ${formatPct(p.model?.probability)}`}
        className={`cs-room cs-room--${side} flex flex-col justify-between rounded-md border-[1.5px] px-3 py-2 text-left transition hover:border-stone-500 hover:shadow-sm ${surface} ${
          selected ? "ring-2 ring-stone-900 ring-offset-0" : ""
        }`}
      >
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="font-mono text-xs font-semibold text-stone-600">{bed}</span>
          {p.age != null && (
            <span className="text-xs text-stone-500">
              {p.age}
              {p.sex ?? ""}
            </span>
          )}
          <span className="flex-1" />
          {isNew && <span className="h-2 w-2 shrink-0 rounded-full bg-blue-600" title="New update" />}
          {openOrders(p).length > 0 && (
            <span
              className="shrink-0 rounded-full border border-[#edd095] bg-[#fef7e8] px-1.5 text-[10px] font-bold text-[#864f00]"
              title="Tests waiting for the nurse"
            >
              {openOrders(p).length} test{openOrders(p).length > 1 ? "s" : ""}
            </span>
          )}
          {alerts.length > 0 && (
            <span
              className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-[10px] font-bold text-white ${
                hasRed ? "bg-[#7f1408]" : "bg-[#c83322]"
              }`}
              title="Unacknowledged alert"
            >
              !
            </span>
          )}
        </div>
        <div className="min-w-0">
          <p className="truncate text-[15px] font-semibold leading-tight text-stone-900">{p.name ?? `Bed ${bed} patient`}</p>
          <p className="truncate text-[13px] leading-tight text-stone-700">{p.admissionReason || "Admitted"}</p>
        </div>
        <div className={`mt-1 flex items-center justify-between gap-2 ${side === "east" ? "flex-row-reverse" : ""}`}>
          <BedSvg side={side} tier={tier} hasAlert={alerts.length > 0} />
          <div className={`flex flex-col leading-tight ${side === "east" ? "items-start" : "items-end"}`}>
            <span className={`font-mono text-2xl font-semibold ${pctColor}`}>
              {formatPct(p.model?.probability)}
            </span>
            {Math.abs(delta) >= 0.5 && (
              <span className={`font-mono text-[11px] font-semibold ${delta > 0 ? "text-[#a22417]" : "text-blue-700"}`}>
                {delta > 0 ? `↑${delta}` : `↓${Math.abs(delta)}`}
              </span>
            )}
          </div>
        </div>
      </button>
    );
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold text-stone-900">Ward 4/5</h2>
        <div className="flex items-center gap-1.5 text-xs font-semibold">
          <span className="rounded-full bg-[#fff1ef] px-2.5 py-0.5 text-[#a22417]">{counts.high} High</span>
          <span className="rounded-full bg-[#fef7e8] px-2.5 py-0.5 text-[#864f00]">{counts.elevated} Elevated</span>
          <span className="rounded-full bg-[#eef5f0] px-2.5 py-0.5 text-[#245c39]">{counts.low} Low</span>
          {counts.unscored > 0 && (
            <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-stone-600">{counts.unscored} Scoring…</span>
          )}
        </div>
      </div>

      {/* Architectural 8-bed floorplan */}
      <div
        role="region"
        aria-label="Ward 4/5 floorplan"
        className="grid min-h-0 flex-1 grid-cols-[1fr_54px_1fr] rounded-xl border-2 border-[#c6c3bc] bg-[#e9e7e1] p-2"
      >
        <div className="grid min-h-0 grid-rows-4 gap-2">{westBeds.map((b) => renderRoom(b, "west"))}</div>

        <div aria-hidden="true" className="relative flex flex-col items-center justify-between py-4">
          <div className="z-10 flex flex-col items-center gap-1 rounded border border-[#c6c3bc] bg-[#f5f4f0] px-1 py-1.5 text-[9px] font-bold tracking-wider text-stone-600">
            <span className={`h-2 w-2 rounded-full ${openAlertCount > 0 ? "bg-[#c83322]" : "bg-[#4f8c66]"}`} />
            <span>NURSES</span>
          </div>
          <span className="select-none text-[10px] font-semibold tracking-[0.18em] text-stone-500 [writing-mode:vertical-rl] rotate-180">
            HALLWAY
          </span>
          <span />
        </div>

        <div className="grid min-h-0 grid-rows-4 gap-2">{eastBeds.map((b) => renderRoom(b, "east"))}</div>
      </div>

      <div className="flex items-center justify-between gap-2 pt-1">
        {openAlertCount > 0 ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#c83322] px-3 py-1 text-xs font-semibold text-white">
            {openAlertCount} alert{openAlertCount > 1 ? "s" : ""} not seen yet
          </span>
        ) : (
          <span className="text-xs text-stone-500">{WARD_BEDS.length - counts.open}/{WARD_BEDS.length} beds occupied</span>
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
