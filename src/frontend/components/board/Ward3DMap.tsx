"use client";

import type { Patient, RiskLevel } from "@/shared/types";
import { riskLevel } from "@/shared/risk";
import {
  TIER_LABEL,
  WARD_BEDS,
  formatPct,
  latestActivityIso,
  openOrders,
  recentDeltaPct,
} from "@/frontend/lib/api";
import { PatientAvatar } from "@/frontend/components/PatientAvatar";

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
          headFront: "#b42318",
          headTop: "#cf3f34",
          headSide: "#8c1a11",
          blanketTop: "#f9d6d2",
          blanketFront: "#ebb5af",
          blanketFoot: "#dca099",
          blanketStroke: "#d89a93",
          monitorDot: "#d92d20",
        }
      : tier === "elevated"
      ? {
          headFront: "#b55d0c",
          headTop: "#cf7522",
          headSide: "#8c4607",
          blanketTop: "#fae7c5",
          blanketFront: "#ecd09e",
          blanketFoot: "#dfbe85",
          blanketStroke: "#d8b477",
          monitorDot: "#d97706",
        }
      : tier === "low"
      ? {
          headFront: "#2d6a47",
          headTop: "#3f825b",
          headSide: "#204f34",
          blanketTop: "#d9ece0",
          blanketFront: "#bddbc9",
          blanketFoot: "#a7ccb6",
          blanketStroke: "#9bc1aa",
          monitorDot: "#16a34a",
        }
      : {
          headFront: "#8e6d63",
          headTop: "#a4847a",
          headSide: "#6e5249",
          blanketTop: "#efe2dc",
          blanketFront: "#e1cfc7",
          blanketFoot: "#d4bfb5",
          blanketStroke: "#cab4aa",
          monitorDot: "#8e6d63",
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
          fill="#fffbf9"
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
          fill="#e4d2ca"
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
          fill="#fffbf9"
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
      <polygon points="12,32 42,45 42,60 12,47" fill="#8e4a36" />
      <polygon points="42,45 72,32 72,47 42,60" fill="#733928" />
      {/* Warm porcelain desk top */}
      <polygon
        points="42,18 74,32 42,46 10,32"
        fill="#fffbf9"
        stroke="#dfcac2"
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
  const hasHighRisk = patients.some((p) => riskLevel(p.model?.probability) === "high");

  const render3DRoom = (bed: string, side: "west" | "east") => {
    const p = byBed.get(bed);

    if (!p) {
      return (
        <button
          key={bed}
          type="button"
          onClick={() => onAdmitClick?.(bed)}
          aria-label={`Bed ${bed}, open, click to admit from note`}
          className="group relative flex min-h-[144px] min-w-0 flex-col justify-between rounded-xl border border-dashed border-[#d7bfb6] bg-[#fffbf9]/70 px-3.5 py-3 text-left text-[#7b6760] shadow-[0_4px_0_#e5d3cb] transition-all duration-200 hover:-translate-y-1 hover:border-[#8e4a36] hover:bg-[#fffbf9] hover:text-[#3e1d13] hover:shadow-[0_7px_0_#dcc5bc,0_14px_24px_rgba(60,36,28,0.09)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8e4a36]"
        >
          {/* Architectural doorway notch on hallway edge */}
          <span
            aria-hidden="true"
            className={`absolute top-1/2 h-8 w-1.5 -translate-y-1/2 rounded-full bg-[#e9d7cf] transition-colors group-hover:bg-[#8e4a36]/50 ${
              side === "west" ? "-right-[4px]" : "-left-[4px]"
            }`}
          />

          <div className="flex min-w-0 items-center justify-between gap-2">
            <span className="rounded-md bg-[#f5e5df] px-2 py-0.5 font-mono text-xs font-semibold text-[#6b5852]">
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
            <span className="shrink-0 rounded-lg border border-[#dfcac2] bg-[#fffbf9] px-3 py-1.5 text-xs font-semibold text-[#6b5852] transition group-hover:border-[#8e4a36] group-hover:bg-[#fbdad0] group-hover:text-[#3e1d13]">
              + Admit
            </span>
          </div>
        </button>
      );
    }

    const tier = riskLevel(p.model?.probability);
    const delta = recentDeltaPct(p);
    const lastIso = latestActivityIso(p);
    const isNew = !!lastIso && (!lastSeen[p.id] || lastIso > lastSeen[p.id]);
    const orders = openOrders(p);
    const selected = selectedId === p.id;

    const cardSurface =
      tier === "high"
        ? "border-[#e4ada7] bg-[#fff8f7] shadow-[0_5px_0_#e4b9b3,0_10px_20px_rgba(180,35,24,0.08)] hover:shadow-[0_8px_0_#dda8a1,0_18px_28px_rgba(180,35,24,0.14)]"
        : tier === "elevated"
        ? "border-[#e4ca90] bg-[#fffcf4] shadow-[0_5px_0_#e2cca0,0_10px_20px_rgba(154,91,0,0.07)] hover:shadow-[0_8px_0_#d8be8a,0_18px_28px_rgba(154,91,0,0.12)]"
        : tier === "low"
        ? "border-[#cfe0d5] bg-[#fffbf9] shadow-[0_5px_0_#d5e2da,0_10px_20px_rgba(39,94,62,0.06)] hover:shadow-[0_8px_0_#c6d8cd,0_18px_28px_rgba(39,94,62,0.11)]"
        : "border-[#e4d2ca] bg-[#fffbf9] shadow-[0_5px_0_#dfd0c9,0_10px_20px_rgba(60,36,28,0.06)] hover:shadow-[0_8px_0_#d3c0b8,0_18px_28px_rgba(60,36,28,0.11)]";

    const pctColor =
      tier === "high" ? "text-[#b42318]" : tier === "elevated" ? "text-[#9a5b00]" : "text-[#241a17]";
    const tierBadge =
      tier === "high"
        ? "border border-[#efc0ba] bg-[#fdeceb] text-[#b42318]"
        : tier === "elevated"
        ? "border border-[#ebd49f] bg-[#fdf6e3] text-[#9a5b00]"
        : tier === "low"
        ? "border border-[#c7dfd0] bg-[#edf6f0] text-[#275e3e]"
        : "border border-[#e4d2ca] bg-[#f5e5df] text-[#6b5852]";

    return (
      <button
        key={bed}
        type="button"
        onClick={() => onSelect?.(p.id)}
        aria-label={`Bed ${p.bed}, ${p.name ? `${p.name}, ` : ""}${p.admissionReason || "inpatient"}, MI risk ${formatPct(p.model?.probability)}`}
        className={`group relative flex min-h-[144px] min-w-0 flex-col justify-between rounded-xl border px-3.5 py-3 text-left transition-all duration-200 hover:-translate-y-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8e4a36] ${cardSurface} ${
          selected ? "-translate-y-1 ring-2 ring-[#3c241c]" : ""
        }`}
      >
        {/* Architectural doorway opening onto the central corridor */}
        <span
          aria-hidden="true"
          className={`absolute top-1/2 h-8 w-1.5 -translate-y-1/2 rounded-full bg-[#e6d3cb] transition-colors group-hover:bg-[#8e4a36] ${
            side === "west" ? "-right-[4px]" : "-left-[4px]"
          }`}
        />

        {/* Room Header: Crisp horizontal typography + patient face */}
        <div className="flex min-w-0 items-center gap-2">
          <PatientAvatar name={p.name} sex={p.sex} age={p.age} size={34} />
          <span className="shrink-0 rounded-md bg-[#3c241c] px-2 py-0.5 font-mono text-xs font-semibold text-[#fffbf9]">
            {p.bed}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="truncate text-[15px] font-semibold leading-tight text-[#241a17]">
                {p.name ?? `Bed ${p.bed} patient`}
              </span>
              {p.age != null && (
                <span className="shrink-0 text-xs font-medium text-[#6b5852]">
                  {p.age}
                  {p.sex ?? ""}
                </span>
              )}
            </div>
            <p className="truncate text-xs text-[#6b5852]">{p.admissionReason || "Admitted"}</p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {isNew && <span className="h-2 w-2 rounded-full bg-[#8e4a36]" title="New update" />}
            {orders.length > 0 && (
              <span
                className="rounded-full border border-[#e5ce98] bg-[#fffbf9] px-2 py-0.5 text-[10px] font-semibold text-[#9a5b00]"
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
            <div className="mt-1.5 flex items-center gap-1.5">
              <span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${tierBadge}`}>
                {tier ? TIER_LABEL[tier] : "Scoring"}
              </span>
              {Math.abs(delta) >= 0.5 && (
                <span
                  className={`font-mono text-xs font-semibold ${
                    delta > 0 ? "text-[#b42318]" : "text-[#275e3e]"
                  }`}
                >
                  {delta > 0 ? `↑${delta}` : `↓${Math.abs(delta)}`}
                </span>
              )}
            </div>
          </div>
        </div>
      </button>
    );
  };

  return (
    <div className="pb-2">
      {/* Clean Flat 2-Wing Architectural Floorplan */}
      <div
        role="region"
        aria-label="Ward 4/5 floorplan"
        className="rounded-2xl border border-[#dec8bf] bg-gradient-to-b from-[#f6e8e2] to-[#eedad2] p-3 sm:p-4"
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
              <span className="rounded-md border border-[#e4cfc7] bg-[#fffbf9] px-2 py-0.5 font-mono text-[9px] font-semibold tracking-wider text-[#6b5852]">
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
