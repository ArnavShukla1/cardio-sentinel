"use client";

import type { Patient, RiskLevel } from "@/shared/types";
import {
  WARD_BEDS,
  bandLevel,
  formatPct,
  openOrders,
  recentDeltaPct,
  riskBand,
  unackedAlerts,
} from "@/frontend/lib/api";
import { PatientAvatar } from "@/frontend/components/PatientAvatar";
import { hospitalTriageCode, usePriorityOrder } from "@/frontend/lib/priority";

/**
 * Sculpted 3/4-perspective 3D hospital bed SVG (true axonometric extrusion).
 * Mirrors cleanly on the East wing so every headboard rests against its outer room wall.
 */
function Bed3DSvg({
  side,
  tier,
  empty,
}: {
  side: "west" | "east";
  tier: RiskLevel | null;
  empty?: boolean;
}) {
  const flip = side === "east" ? "scale(-1 1) translate(-180 0)" : undefined;

  if (empty) {
    return (
      <svg
        className="h-[78px] w-[136px] shrink-0 sm:h-[88px] sm:w-[154px]"
        viewBox="0 0 180 106"
        aria-hidden="true"
      >
        <g transform={flip}>
          {/* Subtle floor shadow */}
          <polygon points="24,74 114,101 146,74 58,49" fill="rgba(110,76,63,0.06)" />
          {/* Wireframe headboard */}
          <polygon
            points="56,28 28,52 28,31 56,7"
            fill="rgba(255,251,249,0.55)"
            stroke="#c9b3aa"
            strokeWidth="1.4"
            strokeDasharray="4 3"
          />
          {/* Wireframe mattress top */}
          <polygon
            points="56,28 142,54 114,78 28,52"
            fill="rgba(255,251,249,0.65)"
            stroke="#c9b3aa"
            strokeWidth="1.4"
            strokeDasharray="4 3"
          />
          {/* Wireframe mattress front + foot thickness */}
          <polygon
            points="28,52 114,78 114,90 28,64"
            fill="rgba(243,227,220,0.4)"
            stroke="#d4c0b8"
            strokeWidth="1.2"
            strokeDasharray="4 3"
          />
          <polygon
            points="114,78 142,54 142,66 114,90"
            fill="rgba(232,213,205,0.45)"
            stroke="#d4c0b8"
            strokeWidth="1.2"
            strokeDasharray="4 3"
          />
          {/* Wireframe pillow */}
          <polygon
            points="57,33 76,39 56,56 37,50"
            fill="none"
            stroke="#cfb9b0"
            strokeWidth="1.2"
            strokeDasharray="3 2.5"
          />
        </g>
      </svg>
    );
  }

  const palette =
    tier === "high"
      ? {
          headFront: "#991b1b",
          headTop: "#b42318",
          headSide: "#68100a",
          blanketTop: "#ef9d93",
          blanketFront: "#d67267",
          blanketFoot: "#bc564b",
          blanketStroke: "#b35449",
          monitorDot: "#dc2626",
        }
      : tier === "elevated"
      ? {
          headFront: "#9a4a06",
          headTop: "#b86108",
          headSide: "#6e3602",
          blanketTop: "#f4d38c",
          blanketFront: "#e0b35a",
          blanketFoot: "#c7963b",
          blanketStroke: "#ba8b34",
          monitorDot: "#d97706",
        }
      : tier === "low"
      ? {
          headFront: "#194d30",
          headTop: "#246641",
          headSide: "#103822",
          blanketTop: "#b5dec6",
          blanketFront: "#8cc5a4",
          blanketFoot: "#6eab88",
          blanketStroke: "#5c9976",
          monitorDot: "#16a34a",
        }
      : {
          headFront: "#705e57",
          headTop: "#8e7b73",
          headSide: "#564741",
          blanketTop: "#e8e2d8",
          blanketFront: "#d6cfc4",
          blanketFoot: "#c4bcb0",
          blanketStroke: "#b5aca0",
          monitorDot: "#705e57",
        };

  return (
    <svg
      className="h-[78px] w-[136px] shrink-0 sm:h-[88px] sm:w-[154px]"
      viewBox="0 0 180 106"
      aria-hidden="true"
    >
      <g transform={flip}>
        {/* Grounded ambient floor shadow */}
        <polygon points="20,74 114,103 148,74 56,47" fill="rgba(60,36,28,0.10)" />

        {/* Rolling hospital bed frame & casters */}
        <g stroke="#7c665f" strokeWidth="2.4" strokeLinecap="round">
          <line x1="34" y1="64" x2="34" y2="73" />
          <line x1="110" y1="88" x2="110" y2="96" />
          <line x1="136" y1="66" x2="136" y2="74" />
        </g>
        <circle cx="34" cy="74" r="2.6" fill="#4a3630" />
        <circle cx="110" cy="97" r="2.6" fill="#4a3630" />
        <circle cx="136" cy="75" r="2.6" fill="#4a3630" />

        {/* Bedside vitals monitor stand (back-left near headboard) */}
        <g>
          <line x1="77" y1="22" x2="77" y2="33" stroke="#9b847c" strokeWidth="2" />
          <polygon points="67,10 87,16 87,27 67,21" fill="#3c241c" stroke="#241a17" strokeWidth="1" />
          <polygon points="69,12 85,17 85,25 69,20" fill="#2c1b15" />
          <polyline
            points="71,17 74,18 76,15 78,20 80,18 83,19"
            fill="none"
            stroke={palette.monitorDot}
            strokeWidth="1.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="83" cy="17" r="1.4" fill={palette.monitorDot} />
        </g>

        {/* Extruded 3D headboard */}
        <polygon points="22,28 28,30 28,65 22,63" fill={palette.headSide} />
        <polygon points="50,4 56,6 28,30 22,28" fill={palette.headTop} />
        <polygon points="56,6 56,28 28,52 28,30" fill={palette.headFront} />

        {/* 3D Mattress body (top + shaded front + foot side) */}
        <polygon
          points="56,28 142,54 114,78 28,52"
          fill="#fffefb"
          stroke="#dbc8c1"
          strokeWidth="1.1"
          strokeLinejoin="round"
        />
        <polygon
          points="28,52 114,78 114,91 28,65"
          fill="#f2e4de"
          stroke="#dbc8c1"
          strokeWidth="1"
          strokeLinejoin="round"
        />
        <polygon
          points="114,78 142,54 142,67 114,91"
          fill="#ddd7cc"
          stroke="#d1bbb2"
          strokeWidth="1"
          strokeLinejoin="round"
        />

        {/* Sculpted 3D pillow */}
        <polygon
          points="37,48 56,54 56,58 37,52"
          fill="#ead9d2"
          stroke="#d9c4bc"
          strokeWidth="0.9"
          strokeLinejoin="round"
        />
        <polygon
          points="57,30 76,36 56,54 37,48"
          fill="#fffdf9"
          stroke="#decbc3"
          strokeWidth="1.1"
          strokeLinejoin="round"
        />
        <line x1="47" y1="45" x2="65" y2="39" stroke="#eee1db" strokeWidth="1" strokeLinecap="round" />

        {/* Draped 3D risk-tinted blanket (top + front drape + foot drape) */}
        <polygon
          points="85,37 140,53.5 112,77.5 57,61"
          fill={palette.blanketTop}
          stroke={palette.blanketStroke}
          strokeWidth="1.1"
          strokeLinejoin="round"
        />
        {/* Folded white sheet cuff along top edge of blanket */}
        <polygon
          points="85,37 94,39.7 66,63.7 57,61"
          fill="#fffefb"
          stroke={palette.blanketStroke}
          strokeWidth="0.9"
          strokeLinejoin="round"
        />
        {/* Blanket front overhang */}
        <polygon
          points="57,61 112,77.5 112,88 57,71.5"
          fill={palette.blanketFront}
          stroke={palette.blanketStroke}
          strokeWidth="1"
          strokeLinejoin="round"
        />
        {/* Blanket foot-end overhang */}
        <polygon
          points="112,77.5 140,53.5 140,64 112,88"
          fill={palette.blanketFoot}
          stroke={palette.blanketStroke}
          strokeWidth="1"
          strokeLinejoin="round"
        />

        {/* 3D Side safety rail along front edge */}
        <g stroke="#8e7770" strokeLinecap="round" strokeLinejoin="round" fill="none">
          <line x1="42" y1="56" x2="42" y2="45" strokeWidth="2" />
          <line x1="74" y1="65.5" x2="74" y2="54.5" strokeWidth="2" />
          <line x1="42" y1="45" x2="74" y2="54.5" strokeWidth="2.4" />
          <line x1="42" y1="50.5" x2="74" y2="60" strokeWidth="1.3" opacity="0.7" />
        </g>
      </g>
    </svg>
  );
}

/** Raised 3D architectural Nurses Station counter in the central corridor. */
function NursesDesk3DSvg({ hasHighRisk }: { hasHighRisk: boolean }) {
  return (
    <svg className="h-[58px] w-[72px]" viewBox="0 0 84 68" aria-hidden="true">
      {/* Ground shadow */}
      <polygon points="10,50 42,64 74,50 42,36" fill="rgba(60,36,28,0.11)" />
      {/* Extruded desk front walls */}
      <polygon points="12,32 42,45 42,60 12,47" fill="#644b42" />
      <polygon points="42,45 72,32 72,47 42,60" fill="#4a362f" />
      {/* Warm porcelain desk top */}
      <polygon
        points="42,18 74,32 42,46 10,32"
        fill="#fffefb"
        stroke="#d8d1c5"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      {/* Mini central workstation monitor */}
      <polygon points="34,23 50,23 50,31 34,31" fill="#3c241c" rx="1.5" />
      <line x1="42" y1="31" x2="42" y2="35" stroke="#6b5852" strokeWidth="2" />
      <circle cx="42" cy="27" r="2.2" fill={hasHighRisk ? "#d92d20" : "#275e3e"} />
    </svg>
  );
}

export function Ward3DMap({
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
  const byBed = new Map(patients.map((p) => [p.bed, p]));
  const { topPatient, rankById } = usePriorityOrder(patients);
  const topTriage = topPatient ? hospitalTriageCode(topPatient.model?.probability) : null;
  const westBeds = WARD_BEDS.filter((b) => b.startsWith("4"));
  const eastBeds = WARD_BEDS.filter((b) => b.startsWith("5"));
  const hasHighRisk = patients.some(
    (p) => (p.model?.probability ?? 0) > 0.8 && unackedAlerts(p).length > 0,
  );

  const render3DRoom = (bed: string, side: "west" | "east") => {
    const p = byBed.get(bed);

    if (!p) {
      return (
        <button
          key={bed}
          type="button"
          onClick={() => onAdmitClick?.(bed)}
          aria-label={`Bed ${bed}, open, click to admit from note`}
          className="group relative flex min-h-[144px] min-w-0 flex-col justify-between rounded-xl border border-dashed border-[#d7bfb6] bg-[#fffefb]/70 px-3.5 py-3 text-left text-[#7b6760] shadow-[0_4px_0_#e5d3cb] transition-all duration-200 hover:-translate-y-1 hover:border-[#3c241c] hover:bg-[#fffefb] hover:text-[#241a17] hover:shadow-[0_7px_0_#dcc5bc,0_14px_24px_rgba(60,36,28,0.09)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3c241c]"
        >
          {/* Architectural doorway notch on hallway edge */}
          <span
            aria-hidden="true"
            className={`absolute top-1/2 h-8 w-1.5 -translate-y-1/2 rounded-full bg-[#e9d7cf] transition-colors group-hover:bg-[#3c241c]/50 ${
              side === "west" ? "-right-[4px]" : "-left-[4px]"
            }`}
          />

          <div className="flex min-w-0 items-center justify-between gap-2">
            <span className="rounded-md bg-[#efebe3] px-2 py-0.5 font-mono text-xs font-semibold text-[#6b5852]">
              {bed}
            </span>
            <span className="font-mono text-[11px] font-medium text-[#9a867f]">Open bay</span>
          </div>

          <div
            className={`flex min-w-0 items-center justify-between gap-2 ${
              side === "east" ? "flex-row-reverse" : ""
            }`}
          >
            <Bed3DSvg side={side} tier={null} empty />
            <span className="shrink-0 rounded-lg border border-[#d8d1c5] bg-[#fffefb] px-3 py-1.5 text-xs font-semibold text-[#6b5852] transition group-hover:border-[#3c241c] group-hover:bg-[#ede1d8] group-hover:text-[#241a17]">
              + Admit
            </span>
          </div>
        </button>
      );
    }

    const tier = bandLevel(p.model?.probability);
    const band = riskBand(p.model?.probability) ?? "calm";
    const alerting = (p.model?.probability ?? 0) > 0.8 && unackedAlerts(p).length > 0;
    const rank = rankById.get(p.id) ?? null;
    const isTopPriority = rank === 1;
    const triage = hospitalTriageCode(p.model?.probability);
    const delta = recentDeltaPct(p);
    const orders = openOrders(p);
    const selected = selectedId === p.id;

    const cardSurface =
      band === "urgent"
        ? "border-[#d77a6d] bg-[#f8d3cc] [--flash:#e8796a] shadow-[0_5px_0_#d79c93,0_10px_20px_rgba(180,35,24,0.08)]"
        : band === "watch"
        ? "border-[#d6ad57] bg-[#fbe7bd] [--flash:#f19a8c] shadow-[0_5px_0_#d8b873,0_10px_20px_rgba(154,91,0,0.07)]"
        : "border-[#ddd7cc] bg-[#fffefb] [--flash:#f19a8c] shadow-[0_5px_0_#dfd0c9,0_10px_20px_rgba(60,36,28,0.06)]";

    const pctColor =
      band === "urgent" ? "text-[#b42318]" : band === "watch" ? "text-[#7a4600]" : "text-[#241a17]";

    return (
      <button
        key={bed}
        type="button"
        onClick={() => onSelect?.(p.id)}
        aria-label={`${rank ? `Priority #${rank}, ` : ""}Bed ${p.bed}, ${p.name ? `${p.name}, ` : ""}${p.admissionReason || "inpatient"}, ${triage.code} ${triage.label}, MI risk ${formatPct(p.model?.probability)}`}
        className={`group relative flex min-h-[144px] min-w-0 flex-col justify-between rounded-xl border px-3.5 py-3 text-left transition-all duration-200 hover:-translate-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3c241c] ${cardSurface} ${
          alerting ? "tile-flash" : ""
        } ${
          selected ? "-translate-y-1 ring-2 ring-[#3c241c]" : isTopPriority ? "ring-1 ring-[#3c241c]/35" : ""
        }`}
      >
        {/* Architectural doorway opening onto the central corridor */}
        <span
          aria-hidden="true"
          className={`absolute top-1/2 h-8 w-1.5 -translate-y-1/2 rounded-full bg-[#e6d3cb] transition-colors group-hover:bg-[#3c241c] ${
            side === "west" ? "-right-[4px]" : "-left-[4px]"
          }`}
        />

        {/* Room Header: Priority rank + hospital code + patient face */}
        <div className="flex min-w-0 items-center gap-2">
          <PatientAvatar name={p.name} sex={p.sex} age={p.age} size={34} />
          {rank != null && (
            <span
              className={`shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[11px] font-bold ${
                isTopPriority
                  ? `${triage.rank1Bg} ${triage.rank1Text}`
                  : "border border-[#d8d1c5] bg-[#fffefb]/90 text-[#4a322a]"
              }`}
              title={isTopPriority ? "See first (#1 priority)" : `Priority #${rank}`}
            >
              #{rank}
            </span>
          )}
          <span className="shrink-0 rounded-md bg-[#3c241c] px-2 py-0.5 font-mono text-xs font-semibold text-[#fffefb]">
            {p.bed}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="truncate text-[13px] font-semibold leading-tight text-[#241a17]">
                {p.name ?? `Bed ${p.bed} patient`}
              </span>
              {p.age != null && (
                <span className="shrink-0 text-xs font-medium text-[#6b5852]">
                  {p.age}
                  {p.sex ?? ""}
                </span>
              )}
            </div>
            <p className="truncate text-[15px] font-semibold text-[#241a17]">{p.admissionReason || "Admitted"}</p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {isTopPriority && (
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${triage.badgeCls}`}>
                See 1st · {triage.code}
              </span>
            )}
            {orders.length > 0 && (
              <span
                className="rounded-full border border-[#e5ce98] bg-[#fffefb] px-2 py-0.5 text-[10px] font-semibold text-[#9a5b00]"
                title="Tests waiting for the nurse"
              >
                {orders.length} test{orders.length > 1 ? "s" : ""}
              </span>
            )}
          </div>
        </div>

        {/* 3D Bed + Clear Risk Metric */}
        <div
          className={`mt-1 flex min-w-0 items-end justify-between gap-2 ${
            side === "east" ? "flex-row-reverse" : ""
          }`}
        >
          <Bed3DSvg side={side} tier={tier} />

          <div
            className={`flex shrink-0 flex-col pb-1 leading-none ${
              side === "east" ? "items-start" : "items-end"
            }`}
          >
            <span className={`font-mono text-2xl font-bold tracking-tight sm:text-[28px] ${pctColor}`}>
              {formatPct(p.model?.probability)}
            </span>
            {Math.abs(delta) >= 0.5 && (
              <span
                className={`mt-1.5 font-mono text-xs font-semibold ${
                  delta > 0 ? "text-[#9a5b00]" : "text-[#275e3e]"
                }`}
              >
                {delta > 0 ? `↑${delta}` : `↓${Math.abs(delta)}`}
              </span>
            )}
          </div>
        </div>
      </button>
    );
  };

  return (
    <div className="space-y-3 pb-2">
      {/* Hospital-Code "See First" Clinical Banner */}
      {topPatient && topTriage && (
        <button
          type="button"
          onClick={() => onSelect?.(topPatient.id)}
          aria-label={`See first: Priority #1, Bed ${topPatient.bed}, ${topPatient.name ?? "patient"}, ${topTriage.code} ${topTriage.label}, MI risk ${formatPct(topPatient.model?.probability)}`}
          className={`group flex w-full flex-wrap items-center justify-between gap-3 rounded-xl border border-[#d8d1c5] bg-[#fffefb] px-4 py-2.5 text-left transition hover:border-[#3c241c] hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3c241c] ${
            (topPatient.model?.probability ?? 0) > 0.8 && unackedAlerts(topPatient).length > 0
              ? "[--flash:#f8d3cc] tile-flash"
              : ""
          }`}
        >
          <div className="flex min-w-0 items-center gap-3">
            <span
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1 font-mono text-xs font-bold ${topTriage.rank1Bg} ${topTriage.rank1Text}`}
            >
              <span>SEE FIRST</span>
              <span>#1</span>
            </span>
            <PatientAvatar name={topPatient.name} sex={topPatient.sex} age={topPatient.age} size={32} />
            <span className="shrink-0 rounded bg-[#3c241c] px-2 py-0.5 font-mono text-xs font-semibold text-[#fffefb]">
              Bed {topPatient.bed}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="truncate text-sm font-semibold text-[#241a17]">
                  {topPatient.name ?? `Bed ${topPatient.bed}`}
                </span>
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${topTriage.badgeCls}`}>
                  {topTriage.code} · {topTriage.label}
                </span>
              </div>
              <p className="truncate text-xs text-[#6b5852]">
                {topPatient.admissionReason || "Inpatient"}
                {topPatient.model?.topDrivers?.[0]
                  ? ` · Top driver: ${topPatient.model.topDrivers[0].feature}`
                  : ""}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            <span className={`font-mono text-xl font-bold tracking-tight ${topTriage.pctText}`}>
              {formatPct(topPatient.model?.probability)}
            </span>
            <span className="text-xs font-semibold text-[#3c241c] transition-transform group-hover:translate-x-0.5">
              Open chart →
            </span>
          </div>
        </button>
      )}

      {/* Clean Flat 2-Wing Architectural Floorplan */}
      <div
        role="region"
        aria-label="Ward 4/5 floorplan"
        className="rounded-2xl border border-[#d7d0c4] bg-gradient-to-b from-[#f2eee7] to-[#e7e1d7] p-3 sm:p-4"
      >
        <div className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_88px_minmax(0,1fr)] md:gap-4">
          {/* West Wing (4A–4D) */}
          <div className="grid min-w-0 grid-rows-4 gap-3.5">
            {westBeds.map((b) => render3DRoom(b, "west"))}
          </div>

          {/* Central Corridor + Raised 3D Nurses Station */}
          <div
            aria-hidden="true"
            className="hidden flex-col items-center justify-between rounded-xl border border-[#e5d1c9] bg-[#f8ece7]/85 py-5 shadow-[inset_0_2px_6px_rgba(60,36,28,0.05)] md:flex"
          >
            <div className="flex flex-col items-center gap-1">
              <NursesDesk3DSvg hasHighRisk={hasHighRisk} />
              <span className="rounded-md border border-[#ded8cd] bg-[#fffefb] px-2 py-0.5 font-mono text-[9px] font-semibold tracking-wider text-[#6b5852]">
                NURSES
              </span>
            </div>

            <div className="flex flex-1 flex-col items-center justify-center gap-2 py-4">
              <span className="h-12 w-px bg-gradient-to-b from-transparent via-[#cfb7ad] to-transparent" />
              <span className="select-none font-mono text-[10px] font-semibold tracking-[0.26em] text-[#9b847c] [writing-mode:vertical-rl] rotate-180">
                WARD 4 / 5 CORRIDOR
              </span>
              <span className="h-12 w-px bg-gradient-to-b from-transparent via-[#cfb7ad] to-transparent" />
            </div>

            <div className="flex flex-col items-center gap-0.5 font-mono text-[9px] font-medium text-[#9b847c]">
              <span>4A–4D</span>
              <span>5A–5D</span>
            </div>
          </div>

          {/* East Wing (5A–5D) */}
          <div className="grid min-w-0 grid-rows-4 gap-3.5">
            {eastBeds.map((b) => render3DRoom(b, "east"))}
          </div>
        </div>
      </div>
    </div>
  );
}
