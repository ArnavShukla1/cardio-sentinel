"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import type { Patient, RiskLevel } from "@/shared/types";
import {
  WARD_BEDS,
  bandLevel,
  formatPct,
  openOrders,
  recentDeltaPct,
  unackedAlerts,
} from "@/frontend/lib/api";
import { PatientAvatar } from "@/frontend/components/PatientAvatar";
import { hospitalTriageCode, usePriorityOrder } from "@/frontend/lib/priority";

function shortPatientName(name: string | undefined, bed: string): string {
  if (!name?.trim()) return `Bed ${bed}`;
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 10);
  return `${parts[0][0]}. ${parts[parts.length - 1]}`;
}

// ─── Isometric projection engine (ai-iso-skill: box + SVG matrix() faces) ───
const C = Math.cos(Math.PI / 6); // 0.8660254
const S = 0.5;
const OX = 390;
const OY = 104;

// Tightly cropped architectural viewBox so the 3D ward diorama fills the screen immersively
const VB_X = 70;
const VB_Y = 26;
const VB_W = 780;
const VB_H = 534;

function iso(x: number, y: number, z: number): [number, number] {
  return [OX + (x - y) * C, OY + (x + y) * S - z];
}

function pts(coords: readonly [number, number, number][]): string {
  return coords
    .map(([x, y, z]) => {
      const [sx, sy] = iso(x, y, z);
      return `${sx.toFixed(1)},${sy.toFixed(1)}`;
    })
    .join(" ");
}

/** SVG matrix() that maps flat 2D (u, v) onto the horizontal XY top face at elevation z. */
function topFaceMatrix(x: number, y: number, z: number): string {
  const [e, f] = iso(x, y, z);
  return `matrix(${C.toFixed(4)} ${S} ${(-C).toFixed(4)} ${S} ${e.toFixed(1)} ${f.toFixed(1)})`;
}

/** 3D extruded isometric box primitive (top + left-front + right-front faces). */
function IsoBox({
  x,
  y,
  z,
  dx,
  dy,
  dz,
  top,
  left,
  right,
  flashTop,
  flashLeft,
  flashRight,
  stroke = "rgba(60,36,28,0.16)",
  strokeWidth = 0.9,
  dashed = false,
}: {
  x: number;
  y: number;
  z: number;
  dx: number;
  dy: number;
  dz: number;
  top: string;
  left: string;
  right: string;
  flashTop?: string;
  flashLeft?: string;
  flashRight?: string;
  stroke?: string;
  strokeWidth?: number;
  dashed?: boolean;
}) {
  const dash = dashed ? "4 3" : undefined;
  return (
    <g stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round" strokeDasharray={dash}>
      {/* Left-front face (+Y normal, facing SW) */}
      <polygon
        points={pts([
          [x, y + dy, z],
          [x + dx, y + dy, z],
          [x + dx, y + dy, z + dz],
          [x, y + dy, z + dz],
        ])}
        fill={left}
        className={flashLeft ? "svg-flash" : undefined}
        style={flashLeft ? ({ "--svg-flash": flashLeft } as CSSProperties) : undefined}
      />
      {/* Right-front face (+X normal, facing SE) */}
      <polygon
        points={pts([
          [x + dx, y, z],
          [x + dx, y + dy, z],
          [x + dx, y + dy, z + dz],
          [x + dx, y, z + dz],
        ])}
        fill={right}
        className={flashRight ? "svg-flash" : undefined}
        style={flashRight ? ({ "--svg-flash": flashRight } as CSSProperties) : undefined}
      />
      {/* Top face (+Z normal) */}
      <polygon
        points={pts([
          [x, y, z + dz],
          [x + dx, y, z + dz],
          [x + dx, y + dy, z + dz],
          [x, y + dy, z + dz],
        ])}
        fill={top}
        className={flashTop ? "svg-flash" : undefined}
        style={flashTop ? ({ "--svg-flash": flashTop } as CSSProperties) : undefined}
      />
    </g>
  );
}

/** Flat horizontal isometric quad on the XY plane at height z. */
function IsoQuad({
  x,
  y,
  z,
  dx,
  dy,
  fill,
  flashFill,
  stroke,
  strokeWidth = 1,
  dashed = false,
}: {
  x: number;
  y: number;
  z: number;
  dx: number;
  dy: number;
  fill: string;
  flashFill?: string;
  stroke?: string;
  strokeWidth?: number;
  dashed?: boolean;
}) {
  return (
    <polygon
      points={pts([
        [x, y, z],
        [x + dx, y, z],
        [x + dx, y + dy, z],
        [x, y + dy, z],
      ])}
      fill={fill}
      stroke={stroke}
      strokeWidth={strokeWidth}
      strokeLinejoin="round"
      strokeDasharray={dashed ? "4 3" : undefined}
      className={flashFill ? "svg-flash" : undefined}
      style={flashFill ? ({ "--svg-flash": flashFill } as CSSProperties) : undefined}
    />
  );
}

function tierColors(tier: RiskLevel | null) {
  if (tier === "high") {
    return {
      floor: "#f9dcd8",
      floorFlash: "#f1aba2",
      floorStroke: "#cf756a",
      headTop: "#b42318",
      headLeft: "#8c1810",
      headRight: "#68100a",
      duvetTop: "#ef9d93",
      duvetLeft: "#d67267",
      duvetRight: "#bc564b",
      duvetFlashTop: "#c83322",
      duvetFlashLeft: "#991b1b",
      duvetFlashRight: "#7a1414",
      monitor: "#dc2626",
      pctText: "#991b1b",
      pillBorder: "#d77a6d",
      pillBg: "#fff8f7",
    };
  }
  if (tier === "elevated") {
    return {
      floor: "#fbf0d4",
      floorFlash: "#f4b9ae",
      floorStroke: "#d4a84e",
      headTop: "#b86108",
      headLeft: "#914a05",
      headRight: "#6e3602",
      duvetTop: "#f4d38c",
      duvetLeft: "#e0b35a",
      duvetRight: "#c7963b",
      duvetFlashTop: "#d95b4c",
      duvetFlashLeft: "#b42318",
      duvetFlashRight: "#8c1810",
      monitor: "#d97706",
      pctText: "#7a4600",
      pillBorder: "#d6ad57",
      pillBg: "#fffdf6",
    };
  }
  if (tier === "low") {
    return {
      floor: "#e6f3eb",
      floorFlash: "#b8dec7",
      floorStroke: "#7eb595",
      headTop: "#246641",
      headLeft: "#194d30",
      headRight: "#103822",
      duvetTop: "#b5dec6",
      duvetLeft: "#8cc5a4",
      duvetRight: "#6eab88",
      duvetFlashTop: "#2d7a4f",
      duvetFlashLeft: "#1f5c3a",
      duvetFlashRight: "#144228",
      monitor: "#16a34a",
      pctText: "#194d30",
      pillBorder: "#8ec4a4",
      pillBg: "#f9fdfb",
    };
  }
  return {
    floor: "#f6f3ec",
    floorFlash: "#f4b9ae",
    floorStroke: "#ddd7cc",
    headTop: "#8e7b73",
    headLeft: "#705e57",
    headRight: "#564741",
    duvetTop: "#e8e2d8",
    duvetLeft: "#d6cfc4",
    duvetRight: "#c4bcb0",
    duvetFlashTop: "#d95b4c",
    duvetFlashLeft: "#b42318",
    duvetFlashRight: "#8c1810",
    monitor: "#8e7b73",
    pctText: "#6b5852",
    pillBorder: "#ddd7cc",
    pillBg: "#fffefb",
  };
}

/** True isometric hospital bed built from IsoBox primitives inside a bay (headwall along bayX). */
function IsoHospitalBed({
  bx,
  by,
  tier,
  alerting = false,
  empty,
}: {
  bx: number;
  by: number;
  tier: RiskLevel | null;
  alerting?: boolean;
  empty?: boolean;
}) {
  // Bed sits centered in the bay: headboard near x = bx + 14, footboard at x = bx + 98, y = by + 26..80
  const x0 = bx + 16;
  const y0 = by + 30;

  if (empty) {
    return (
      <g>
        <IsoQuad x={x0 - 2} y={y0 - 2} z={0.8} dx={84} dy={52} fill="rgba(110,76,63,0.05)" />
        <IsoBox
          x={x0}
          y={y0}
          z={6}
          dx={80}
          dy={48}
          dz={11}
          top="rgba(255,251,249,0.55)"
          left="rgba(243,227,220,0.45)"
          right="rgba(232,213,205,0.45)"
          stroke="#c9b3aa"
          strokeWidth={1}
          dashed
        />
        <IsoBox
          x={x0}
          y={y0}
          z={6}
          dx={6}
          dy={48}
          dz={24}
          top="rgba(255,251,249,0.6)"
          left="rgba(243,227,220,0.5)"
          right="rgba(232,213,205,0.5)"
          stroke="#c9b3aa"
          strokeWidth={1}
          dashed
        />
      </g>
    );
  }

  const col = tierColors(tier);
  return (
    <g>
      {/* Floor shadow */}
      <IsoQuad x={x0 + 2} y={y0 + 3} z={0.8} dx={82} dy={50} fill="rgba(60,36,28,0.12)" />

      {/* Rolling undercarriage legs */}
      {(
        [
          [x0 + 6, y0 + 44],
          [x0 + 72, y0 + 44],
          [x0 + 72, y0 + 4],
        ] as const
      ).map(([lx, ly], idx) => {
        const [tx, ty] = iso(lx, ly, 7);
        const [bx2, by2] = iso(lx, ly, 1);
        return (
          <g key={idx}>
            <line x1={tx} y1={ty} x2={bx2} y2={by2} stroke="#7c665f" strokeWidth="2.2" strokeLinecap="round" />
            <circle cx={bx2} cy={by2} r="2.2" fill="#3c241c" />
          </g>
        );
      })}

      {/* Bedside vitals monitor stand (back-left beside headboard) */}
      <g>
        <IsoBox
          x={x0 + 2}
          y={y0 - 20}
          z={0.8}
          dx={16}
          dy={15}
          dz={18}
          top="#fffefb"
          left="#eee0d9"
          right="#dfc9c0"
        />
        {/* Monitor screen */}
        <IsoBox
          x={x0 + 5}
          y={y0 - 17}
          z={20}
          dx={10}
          dy={10}
          dz={11}
          top="#4a322a"
          left="#2b1b16"
          right="#3c241c"
        />
        {(() => {
          const [mx, my] = iso(x0 + 10, y0 - 7, 26);
          return (
            <circle
              cx={mx}
              cy={my}
              r={alerting ? "2.8" : "2.2"}
              fill={alerting ? "#dc2626" : col.monitor}
              className={alerting ? "svg-flash" : undefined}
              style={alerting ? ({ "--svg-flash": "#7f1408" } as CSSProperties) : undefined}
            />
          );
        })()}
      </g>

      {/* Extruded risk-coded headboard (pulses to deep crimson on unacked alert) */}
      <IsoBox
        x={x0}
        y={y0}
        z={6}
        dx={7}
        dy={48}
        dz={27}
        top={col.headTop}
        left={col.headLeft}
        right={col.headRight}
        flashTop={alerting ? "#991b1b" : undefined}
        flashLeft={alerting ? "#7a1414" : undefined}
        flashRight={alerting ? "#590c0c" : undefined}
      />

      {/* Mattress base */}
      <IsoBox
        x={x0 + 7}
        y={y0}
        z={7}
        dx={73}
        dy={48}
        dz={11}
        top="#fffefb"
        left="#f2e4de"
        right="#ddd7cc"
      />

      {/* Sculpted pillow */}
      <IsoBox
        x={x0 + 11}
        y={y0 + 7}
        z={18}
        dx={17}
        dy={34}
        dz={5}
        top="#ffffff"
        left="#f4e8e2"
        right="#e8d8d0"
      />

      {/* Folded white top sheet cuff */}
      <IsoBox
        x={x0 + 32}
        y={y0 + 1}
        z={18}
        dx={8}
        dy={46}
        dz={4}
        top="#fffefb"
        left="#f4e8e2"
        right="#e6d6ce"
      />

      {/* Draped risk-tinted duvet (pulses cleanly with alert flash on the bed itself) */}
      <IsoBox
        x={x0 + 40}
        y={y0 + 1}
        z={14}
        dx={39}
        dy={46}
        dz={8}
        top={col.duvetTop}
        left={col.duvetLeft}
        right={col.duvetRight}
        flashTop={alerting ? col.duvetFlashTop : undefined}
        flashLeft={alerting ? col.duvetFlashLeft : undefined}
        flashRight={alerting ? col.duvetFlashRight : undefined}
        stroke="rgba(60,36,28,0.16)"
      />

      {/* Raised front safety rail */}
      {(() => {
        const [p1x, p1y] = iso(x0 + 18, y0 + 48, 18);
        const [p2x, p2y] = iso(x0 + 18, y0 + 48, 27);
        const [p3x, p3y] = iso(x0 + 50, y0 + 48, 27);
        const [p4x, p4y] = iso(x0 + 50, y0 + 48, 18);
        return (
          <g stroke="#8c746c" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none">
            <polyline points={`${p1x},${p1y} ${p2x},${p2y} ${p3x},${p3y} ${p4x},${p4y}`} />
          </g>
        );
      })()}
    </g>
  );
}

/** 3D Isometric Nurses Station desk in the central corridor. */
function IsoNursesStation({ hasUrgent }: { hasUrgent: boolean }) {
  const x = 18;
  const y = 148;
  return (
    <g>
      <IsoQuad x={x + 2} y={y + 3} z={0.8} dx={76} dy={46} fill="rgba(60,36,28,0.12)" />
      {/* Warm espresso/walnut reception desk body */}
      <IsoBox
        x={x}
        y={y}
        z={0.8}
        dx={72}
        dy={44}
        dz={21}
        top="#fffefb"
        left="#644b42"
        right="#4a362f"
        stroke="rgba(60,36,28,0.22)"
      />
      {/* Countertop overhang */}
      <IsoBox
        x={x - 2}
        y={y - 2}
        z={21.8}
        dx={76}
        dy={48}
        dz={3}
        top="#fffefb"
        left="#eddcd5"
        right="#dfc8bf"
      />
      {/* Dual clinician monitors */}
      <IsoBox x={x + 14} y={y + 10} z={24.8} dx={14} dy={10} dz={10} top="#4a322a" left="#241a17" right="#3c241c" />
      <IsoBox x={x + 40} y={y + 10} z={24.8} dx={14} dy={10} dz={10} top="#4a322a" left="#241a17" right="#3c241c" />
      {(() => {
        const [bx, by] = iso(x + 62, y + 36, 26);
        return (
          <g>
            <circle cx={bx} cy={by} r="4.5" fill={hasUrgent ? "rgba(180,35,24,0.22)" : "rgba(39,94,62,0.2)"} />
            <circle cx={bx} cy={by} r="2.4" fill={hasUrgent ? "#b42318" : "#275e3e"} />
          </g>
        );
      })()}
      {/* Projected corridor floor label in the wide-open central aisle */}
      <g transform={topFaceMatrix(235, 178, 1)}>
        <text
          x="0"
          y="0"
          fill="#9e867d"
          fontSize="12"
          fontWeight="700"
          letterSpacing="5"
          fontFamily="var(--font-geist-mono), ui-monospace, monospace"
        >
          WARD 4 / 5
        </text>
      </g>
    </g>
  );
}

type FloorId = 1 | 2 | 3;

interface FloorMeta {
  id: FloorId;
  short: string;
  name: string;
  subtitle: string;
}

const FLOORS: readonly FloorMeta[] = [
  { id: 1, short: "1F", name: "Floor 1 · Acute Ward 4/5", subtitle: "Live inpatient beds" },
  { id: 2, short: "2F", name: "Floor 2 · Telemetry Wing 6", subtitle: "Central hub layout" },
  { id: 3, short: "3F", name: "Floor 3 · Cardiac Obs Wing 7", subtitle: "Gallery & echo suite" },
];

interface StaticRoom {
  id: string;
  label: string;
  patientName?: string;
  sex?: "M" | "F";
  age?: number;
  status: string;
  detail: string;
  note: string;
  tier: RiskLevel | null;
  empty?: boolean;
  bx: number;
  by: number;
  bw: number;
  bd: number;
  kind?: "bed" | "lounge" | "echo";
}

const FLOOR_2_ROOMS: readonly StaticRoom[] = [
  { id: "6A", label: "6A", patientName: "Arjun Kumar", sex: "M", age: 64, status: "Stable", detail: "Post-PCI day 1 · Continuous tele", note: "Sinus rhythm · HR 68", tier: "low", bx: 8, by: 8, bw: 160, bd: 118, kind: "bed" },
  { id: "6B", label: "6B", patientName: "Louise Gagnon", sex: "F", age: 73, status: "Watch", detail: "Atrial fibrillation · Rate control", note: "Serial ECG pending", tier: "elevated", bx: 170, by: 8, bw: 160, bd: 118, kind: "bed" },
  { id: "6C", label: "6C", status: "Open", detail: "Open telemetry bay", note: "Cleaned & monitored", tier: null, empty: true, bx: 332, by: 8, bw: 160, bd: 118, kind: "bed" },
  { id: "6D", label: "6D", patientName: "David Okafor", sex: "M", age: 67, status: "Stable", detail: "Heart failure · Diuresis", note: "Net −1.2 L today", tier: "low", bx: 8, by: 214, bw: 160, bd: 118, kind: "bed" },
  { id: "6E", label: "6E", status: "Open", detail: "Open telemetry bay", note: "Ready for transfer", tier: null, empty: true, bx: 170, by: 214, bw: 160, bd: 118, kind: "bed" },
  { id: "6L", label: "Lounge", status: "Common", detail: "Telemetry lounge & supply", note: "Central rhythm wall", tier: null, bx: 332, by: 214, bw: 160, bd: 118, kind: "lounge" },
];

const FLOOR_3_ROOMS: readonly StaticRoom[] = [
  { id: "7A", label: "7A", patientName: "Claire Wong", sex: "F", age: 61, status: "Stable", detail: "Chest pain rule-out · 6h", note: "Repeat hs-TnI normal", tier: "low", bx: 8, by: 8, bw: 120, bd: 126, kind: "bed" },
  { id: "7B", label: "7B", patientName: "Navdeep Singh", sex: "M", age: 70, status: "Watch", detail: "Syncope workup · Holter", note: "Echo scheduled 14:00", tier: "elevated", bx: 130, by: 8, bw: 120, bd: 126, kind: "bed" },
  { id: "7C", label: "7C", status: "Open", detail: "Open observation suite", note: "Ready for admission", tier: null, empty: true, bx: 252, by: 8, bw: 120, bd: 126, kind: "bed" },
  { id: "7D", label: "7D", patientName: "Jean Moreau", sex: "M", age: 55, status: "Stable", detail: "Pericarditis · Discharge prep", note: "Colchicine started", tier: "low", bx: 374, by: 8, bw: 118, bd: 126, kind: "bed" },
  { id: "7E", label: "Echo", status: "Suite", detail: "Transthoracic Echo & Stress", note: "Room available now", tier: null, bx: 8, by: 218, bw: 238, bd: 114, kind: "echo" },
  { id: "7F", label: "7E", status: "Open", detail: "Corner discharge observation", note: "Family alcove adjacent", tier: null, empty: true, bx: 254, by: 218, bw: 238, bd: 114, kind: "bed" },
];

/** Isometric seating alcove for Floor 2 lounge. */
function IsoLoungeFurniture({ bx, by }: { bx: number; by: number }) {
  return (
    <g>
      {/* Warm sofa along back wall */}
      <IsoBox x={bx + 26} y={by + 20} z={1} dx={92} dy={28} dz={13} top="#fbdad0" left="#e4b7a8" right="#d2a293" />
      <IsoBox x={bx + 26} y={by + 20} z={14} dx={92} dy={9} dz={12} top="#f2c4b5" left="#dba999" right="#c89484" />
      {/* Low coffee table */}
      <IsoBox x={bx + 44} y={by + 62} z={1} dx={54} dy={28} dz={9} top="#fffefb" left="#e6d3cb" right="#d8c0b6" />
      {/* Potted indoor plant */}
      <IsoBox x={bx + 128} y={by + 22} z={1} dx={16} dy={16} dz={13} top="#b5745e" left="#8e4a36" right="#733928" />
      <IsoBox x={bx + 130} y={by + 24} z={14} dx={12} dy={12} dz={16} top="#5e9673" left="#3d7353" right="#2d5b40" />
    </g>
  );
}

/** Isometric Echo & Stress diagnostic lab furniture for Floor 3. */
function IsoEchoLab({ bx, by }: { bx: number; by: number }) {
  return (
    <g>
      {/* Exam table */}
      <IsoQuad x={bx + 36} y={by + 40} z={0.8} dx={96} dy={46} fill="rgba(60,36,28,0.10)" />
      <IsoBox x={bx + 36} y={by + 38} z={1} dx={92} dy={42} dz={14} top="#fffefb" left="#ebdcd5" right="#dcc7be" />
      <IsoBox x={bx + 40} y={by + 41} z={15} dx={84} dy={36} dz={4} top="#e4eff7" left="#cfe0ec" right="#bed3e3" />
      {/* Ultrasound cart + monitor */}
      <IsoBox x={bx + 150} y={by + 24} z={1} dx={28} dy={24} dz={22} top="#fffefb" left="#e7d6ce" right="#d7c2b9" />
      <IsoBox x={bx + 156} y={by + 28} z={23} dx={16} dy={12} dz={14} top="#4a322a" left="#241a17" right="#3c241c" />
      {(() => {
        const [mx, my] = iso(bx + 164, by + 40, 30);
        return <circle cx={mx} cy={my} r="2.6" fill="#38bdf8" />;
      })()}
      {/* Clinician stool */}
      <IsoBox x={bx + 188} y={by + 68} z={1} dx={18} dy={18} dz={12} top="#fbdad0" left="#d8a797" right="#c49181" />
    </g>
  );
}

/**
 * Whole-Ward 3D Isometric Diorama Tile (built with ai-iso-skill box/face projection).
 * - Multi-floor hospital switcher (Floor 1 = live active ward; Floors 2 & 3 = distinct sister floor layouts).
 * - Strict back-to-front Painter's Algorithm depth sorting.
 * - Compact jewel pills at rest that organically morph like an amoeba on hover/focus.
 */
export function IsoWardTile({
  patients = [],
  selectedId = null,
  onSelect,
  onAdmitClick,
  topRightHud,
}: {
  patients?: Patient[];
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  onAdmitClick?: (bed: string) => void;
  topRightHud?: ReactNode;
}) {
  const [floor, setFloor] = useState<FloorId>(1);
  const [hoveredBed, setHoveredBed] = useState<string | null>(null);

  const activeFloor = FLOORS.find((f) => f.id === floor) ?? FLOORS[0];
  const cycleFloor = (dir: 1 | -1) => {
    setHoveredBed(null);
    setFloor((cur) => {
      const idx = FLOORS.findIndex((f) => f.id === cur);
      return FLOORS[(idx + dir + FLOORS.length) % FLOORS.length].id;
    });
  };

  const byBed = new Map(patients.map((p) => [p.bed, p]));
  const { topPatient, rankById } = usePriorityOrder(patients);
  const topTriage = topPatient ? hospitalTriageCode(topPatient.model?.probability) : null;
  const westBeds = WARD_BEDS.filter((b) => b.startsWith("4")); // 4A..4D
  const eastBeds = WARD_BEDS.filter((b) => b.startsWith("5")); // 5A..5D
  const hasUrgent = patients.some(
    (p) => (p.model?.probability ?? 0) > 0.8 && unackedAlerts(p).length > 0,
  );

  const BAY_W = 122;
  const BAY_START_X = 8;
  const WEST_Y = 8;
  const EAST_Y = 212;
  const BAY_D = 120;

  const bayOrigin = (wing: "west" | "east", idx: number) => ({
    bx: BAY_START_X + idx * BAY_W,
    by: wing === "west" ? WEST_Y : EAST_Y,
  });

  const renderRoom3D = (bed: string, wing: "west" | "east", idx: number) => {
    const p = byBed.get(bed);
    const { bx, by } = bayOrigin(wing, idx);
    const tier = p ? bandLevel(p.model?.probability) : null;
    const alerting = p ? (p.model?.probability ?? 0) > 0.8 && unackedAlerts(p).length > 0 : false;
    const col = tierColors(tier);
    const rank = p ? rankById.get(p.id) ?? null : null;
    const isTopPriority = rank === 1;
    const triage = p ? hospitalTriageCode(p.model?.probability) : null;
    const isHovered = hoveredBed === bed;
    const isSelected = Boolean(p && selectedId === p.id);
    const lift = isHovered || isSelected ? -6 : isTopPriority ? -2 : 0;

    return (
      <g key={bed}>
        {/* Partition wall separating bay idx-1 and bay idx */}
        {idx > 0 && (
          <IsoBox
            x={bx - 3}
            y={by + 2}
            z={0}
            dx={5}
            dy={BAY_D - 6}
            dz={wing === "west" ? 30 : 20}
            top="#fffefb"
            left="#e9d8d0"
            right="#dcc5bc"
          />
        )}

        <g
          role="button"
          tabIndex={-1}
          aria-label={
            p
              ? `Bed ${bed}, ${p.name ? `${p.name}, ` : ""}${p.admissionReason || "inpatient"}, MI risk ${formatPct(
                  p.model?.probability,
                )}`
              : `Bed ${bed}, open bay, click to admit from note`
          }
          onClick={() => (p ? onSelect?.(p.id) : onAdmitClick?.(bed))}
          onMouseEnter={() => setHoveredBed(bed)}
          onMouseLeave={() => setHoveredBed((cur) => (cur === bed ? null : cur))}
          style={{
            transform: `translateY(${lift}px)`,
            transition: "transform 220ms cubic-bezier(0.34, 1.4, 0.64, 1)",
          }}
          className="cursor-pointer outline-none"
        >
          {/* Room recessed floor pad (pulses on unacknowledged alert; crisp target frame on #1 priority bed) */}
          <IsoQuad
            x={bx + 4}
            y={by + 4}
            z={0.5}
            dx={BAY_W - 9}
            dy={BAY_D - 8}
            fill={p ? col.floor : "rgba(255,254,251,0.72)"}
            flashFill={p && alerting ? col.floorFlash : undefined}
            stroke={
              isHovered || isSelected
                ? "#3c241c"
                : isTopPriority && triage
                ? triage.frameStroke
                : p
                ? col.floorStroke
                : "#d8c2b9"
            }
            strokeWidth={isHovered || isSelected || isTopPriority ? 2.2 : 1.1}
            dashed={!p}
          />
          {isTopPriority && triage && (
            <IsoQuad
              x={bx + 7}
              y={by + 7}
              z={0.7}
              dx={BAY_W - 15}
              dy={BAY_D - 14}
              fill="none"
              stroke={triage.frameStroke}
              strokeWidth={1}
              dashed
            />
          )}

          {/* Corridor half-wall with open doorway gap */}
          {wing === "west" ? (
            <>
              <IsoBox x={bx + 4} y={by + BAY_D - 5} z={0} dx={36} dy={4} dz={12} top="#fffefb" left="#e8d6ce" right="#dac3ba" />
              <IsoBox x={bx + 76} y={by + BAY_D - 5} z={0} dx={40} dy={4} dz={12} top="#fffefb" left="#e8d6ce" right="#dac3ba" />
            </>
          ) : (
            <>
              <IsoBox x={bx + 4} y={by + 1} z={0} dx={36} dy={4} dz={10} top="#fffefb" left="#e8d6ce" right="#dac3ba" />
              <IsoBox x={bx + 76} y={by + 1} z={0} dx={40} dy={4} dz={10} top="#fffefb" left="#e8d6ce" right="#dac3ba" />
            </>
          )}

          {/* Sculpted 3D isometric hospital bed */}
          <IsoHospitalBed bx={bx} by={by} tier={tier} alerting={alerting} empty={!p} />
        </g>
      </g>
    );
  };

  /**
   * Compact jewel-like pill at rest (leaves every 3D bed & corridor unobstructed)
   * that organically morphs and blooms on hover/focus like an amoeba / Dynamic Island
   * to reveal full patient context right in place.
   */
  const renderMorphPin = (bed: string, wing: "west" | "east", idx: number) => {
    const p = byBed.get(bed);
    const { bx, by } = bayOrigin(wing, idx);
    // Anchor neatly above each bed's foot/center so the 3D headboard, monitor, and pillow stay fully visible at rest
    const [cx, cy] =
      wing === "west"
        ? iso(bx + BAY_W * 0.58, by + BAY_D * 0.44, 48)
        : iso(bx + BAY_W * 0.52, by + BAY_D * 0.62, 42);
    const leftPct = ((cx - VB_X) / VB_W) * 100;
    const topPct = ((cy - VB_Y) / VB_H) * 100;

    const isExpanded = hoveredBed === bed;
    const isSelected = Boolean(p && selectedId === p.id);

    if (!p) {
      return (
        <button
          key={`pin-${bed}`}
          type="button"
          onClick={() => onAdmitClick?.(bed)}
          onMouseEnter={() => setHoveredBed(bed)}
          onMouseLeave={() => setHoveredBed((cur) => (cur === bed ? null : cur))}
          onFocus={() => setHoveredBed(bed)}
          onBlur={() => setHoveredBed((cur) => (cur === bed ? null : cur))}
          aria-label={`Bed ${bed}, open bay, click to admit from note`}
          style={{ left: `${leftPct}%`, top: `${topPct}%` }}
          className={`group absolute -translate-x-1/2 -translate-y-1/2 overflow-hidden border text-left transition-all duration-300 ease-[cubic-bezier(0.34,1.38,0.64,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3c241c] ${
            isExpanded
              ? "z-40 scale-105 rounded-2xl border-[#3c241c] bg-[#ede1d8] px-3.5 py-2 text-[#241a17] shadow-[0_12px_28px_rgba(60,36,28,0.16)]"
              : "z-10 rounded-full border-[#dcc6bd] bg-[#fffefb]/95 px-2.5 py-1 text-[#6b5852] shadow-[0_3px_10px_rgba(60,36,28,0.08)] hover:border-[#3c241c]"
          }`}
        >
          <div className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="font-mono text-[11px] font-bold">{bed}</span>
            <span className="text-[11px] font-semibold text-[#3c241c]">+</span>
            <span
              className={`overflow-hidden text-xs font-semibold transition-all duration-300 ease-[cubic-bezier(0.34,1.38,0.64,1)] ${
                isExpanded ? "max-w-[140px] opacity-100" : "max-w-0 opacity-0"
              }`}
            >
              Admit patient
            </span>
          </div>
        </button>
      );
    }

    const tier = bandLevel(p.model?.probability);
    const alerting = (p.model?.probability ?? 0) > 0.8 && unackedAlerts(p).length > 0;
    const col = tierColors(tier);
    const rank = rankById.get(p.id) ?? null;
    const isTopPriority = rank === 1;
    const triage = hospitalTriageCode(p.model?.probability);
    const delta = recentDeltaPct(p);
    const orders = openOrders(p).length;
    const pct = formatPct(p.model?.probability);
    const topDriver = p.model?.topDrivers?.[0];
    const nextTest = p.analysis?.nextTest;

    const riskDot =
      tier === "high"
        ? "bg-[#b42318]"
        : tier === "elevated"
        ? "bg-[#d6ad57]"
        : tier === "low"
        ? "bg-[#275e3e]"
        : "bg-[#8e6d63]";
    const bandBadge = alerting
      ? { cls: "border border-[#e4aba3] bg-[#fdeceb] text-[#991b1b]", text: `${triage.code} · Alert` }
      : { cls: triage.badgeCls, text: `${triage.code} · ${triage.label}` };

    return (
      <button
        key={`pin-${bed}`}
        type="button"
        onClick={() => onSelect?.(p.id)}
        onMouseEnter={() => setHoveredBed(bed)}
        onMouseLeave={() => setHoveredBed((cur) => (cur === bed ? null : cur))}
        onFocus={() => setHoveredBed(bed)}
        onBlur={() => setHoveredBed((cur) => (cur === bed ? null : cur))}
        aria-label={`${rank ? `Priority #${rank}, ` : ""}Bed ${bed}, ${p.name ? `${p.name}, ` : ""}${p.admissionReason || "inpatient"}, ${triage.code} ${triage.label}, MI risk ${pct}`}
        style={{
          left: `${leftPct}%`,
          top: `${topPct}%`,
          borderColor: isExpanded || isSelected ? "#3c241c" : isTopPriority ? triage.frameStroke : col.pillBorder,
        }}
        className={`absolute -translate-x-1/2 -translate-y-1/2 overflow-hidden border bg-[#fffefb]/96 text-left backdrop-blur-sm transition-all duration-300 ease-[cubic-bezier(0.34,1.36,0.64,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3c241c] ${
          alerting && !isExpanded ? "[--flash:#f8d3cc] tile-flash" : ""
        } ${
          isExpanded
            ? "z-40 w-[286px] -translate-y-[58%] rounded-[22px] px-3.5 py-3 shadow-[0_18px_38px_rgba(60,36,28,0.16)]"
            : isTopPriority
            ? "z-30 w-[192px] rounded-[18px] px-2 py-1 shadow-[0_8px_20px_rgba(60,36,28,0.15)] ring-1 ring-[#3c241c]/10"
            : "z-20 w-[186px] rounded-[18px] px-2 py-1 shadow-[0_4px_12px_rgba(60,36,28,0.10)]"
        }`}
      >
        {/* Compact always-visible row (shows priority rank + bed + short name + risk %, smoothly expands with portrait) */}
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex min-w-0 items-center gap-1.5">
            {isExpanded && (
              <PatientAvatar name={p.name} sex={p.sex} age={p.age} size={34} />
            )}
            <div className="min-w-0">
              <div className="flex min-w-0 items-center gap-1">
                {rank != null && (
                  <span
                    className={`inline-flex h-5 shrink-0 items-center rounded-full px-1.5 font-mono text-[10px] font-bold ${
                      isTopPriority
                        ? `${triage.rank1Bg} ${triage.rank1Text}`
                        : "bg-[#efebe3] text-[#5c433a]"
                    }`}
                    title={isTopPriority ? "See first (#1 priority)" : `Priority #${rank}`}
                  >
                    #{rank}
                  </span>
                )}
                <span className="inline-flex h-5 shrink-0 items-center rounded-full bg-[#3c241c] px-1.5 font-mono text-[10px] font-bold text-[#fffefb]">
                  {bed}
                </span>
                <span className="truncate text-[11.5px] font-semibold text-[#241a17]">
                  {isExpanded ? (p.name ?? `Bed ${bed}`) : shortPatientName(p.name, bed)}
                </span>
              </div>
              {isExpanded && (
                <p className="mt-0.5 truncate text-[10.5px] text-[#6b5852]">
                  {isTopPriority && <span className="font-semibold text-[#241a17]">See first · </span>}
                  {p.age != null ? `${p.age}${p.sex ?? ""} · ` : ""}
                  {p.admissionReason || "Admitted"}
                </p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {!isExpanded && <span className={`h-1.5 w-1.5 rounded-full ${riskDot}`} />}
            <span
              className={`font-mono font-bold transition-all duration-200 ${
                isExpanded ? "text-sm" : "text-[11px]"
              }`}
              style={{ color: col.pctText }}
            >
              {pct}
            </span>
          </div>
        </div>

        {/* Organic amoeba-expanded body: reveals smoothly on hover/focus */}
        <div
          className={`grid transition-all duration-300 ease-[cubic-bezier(0.34,1.36,0.64,1)] ${
            isExpanded ? "mt-2 grid-rows-[1fr] opacity-100" : "mt-0 grid-rows-[0fr] opacity-0"
          }`}
        >
          <div className="min-h-0 space-y-1.5 overflow-hidden">
            {(topDriver || nextTest || p.reports.length > 0) && (
              <div className="space-y-0.5 rounded-xl bg-[#f5f2eb] px-2.5 py-1.5 text-[10.5px] leading-snug text-[#4a322a]">
                {topDriver && (
                  <p className="truncate">
                    <span className="font-semibold text-[#6b5852]">Driver: </span>
                    <span className="font-medium text-[#241a17]">
                      {topDriver.feature}
                      {topDriver.value != null && topDriver.value !== "" ? ` ${String(topDriver.value)}` : ""}
                    </span>
                  </p>
                )}
                {nextTest && (
                  <p className="truncate">
                    <span className="font-semibold text-[#6b5852]">Next: </span>
                    <span className="font-medium text-[#241a17]">{nextTest.test}</span>
                  </p>
                )}
                {!topDriver && !nextTest && p.reports.length > 0 && (
                  <p className="truncate font-medium text-[#275e3e]">
                    {p.reports.length} bedside report{p.reports.length > 1 ? "s" : ""} received
                  </p>
                )}
              </div>
            )}
            <div className="flex items-center justify-between gap-2 border-t border-[#efe0d9] pt-1.5">
              <div className="flex items-center gap-1.5">
                {bandBadge && (
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${bandBadge.cls}`}>
                    {bandBadge.text}
                  </span>
                )}
                {Math.abs(delta) >= 0.5 && (
                  <span
                    className={`font-mono text-[10px] font-semibold ${
                      delta > 0 ? "text-[#9a5b00]" : "text-[#275e3e]"
                    }`}
                  >
                    {delta > 0 ? `↑${delta}` : `↓${Math.abs(delta)}`}
                  </span>
                )}
                {orders > 0 && (
                  <span className="rounded-full bg-[#fdf6e3] px-1.5 py-0.5 text-[10px] font-semibold text-[#9a5b00]">
                    {orders} test{orders > 1 ? "s" : ""}
                  </span>
                )}
              </div>
              <span className="text-[10.5px] font-semibold text-[#3c241c]">Open chart →</span>
            </div>
          </div>
        </div>
      </button>
    );
  };

  /** Render a static room on Floor 2 or Floor 3 using the same isometric primitives. */
  const renderStaticRoom3D = (room: StaticRoom, isNorth: boolean, idx: number) => {
    const col = tierColors(room.tier);
    const isHovered = hoveredBed === room.id;
    const lift = isHovered ? -5 : 0;

    return (
      <g key={room.id}>
        {idx > 0 && (
          <IsoBox
            x={room.bx - 3}
            y={room.by + 2}
            z={0}
            dx={5}
            dy={room.bd - 6}
            dz={isNorth ? 30 : 20}
            top="#fffefb"
            left="#e9d8d0"
            right="#dcc5bc"
          />
        )}
        <g
          onMouseEnter={() => setHoveredBed(room.id)}
          onMouseLeave={() => setHoveredBed((cur) => (cur === room.id ? null : cur))}
          style={{
            transform: `translateY(${lift}px)`,
            transition: "transform 220ms cubic-bezier(0.34, 1.4, 0.64, 1)",
          }}
          className="cursor-pointer"
        >
          <IsoQuad
            x={room.bx + 4}
            y={room.by + 4}
            z={0.5}
            dx={room.bw - 8}
            dy={room.bd - 8}
            fill={
              room.kind === "lounge"
                ? "#f8eee8"
                : room.kind === "echo"
                ? "#f2f7fa"
                : room.empty
                ? "rgba(255,251,249,0.72)"
                : col.floor
            }
            stroke={isHovered ? "#3c241c" : room.empty ? "#d8c2b9" : col.floorStroke}
            strokeWidth={isHovered ? 2 : 1.1}
            dashed={Boolean(room.empty)}
          />
          {room.kind === "lounge" ? (
            <IsoLoungeFurniture bx={room.bx} by={room.by} />
          ) : room.kind === "echo" ? (
            <IsoEchoLab bx={room.bx} by={room.by} />
          ) : (
            <IsoHospitalBed
              bx={room.bx + Math.max(0, (room.bw - 122) * 0.4)}
              by={room.by + Math.max(0, (room.bd - 120) * 0.4)}
              tier={room.tier}
              empty={room.empty}
            />
          )}
        </g>
      </g>
    );
  };

  /** Amoeba-morphing pin for Floor 2 & Floor 3 rooms. */
  const renderStaticMorphPin = (room: StaticRoom, isNorth: boolean) => {
    const [cx, cy] = isNorth
      ? iso(room.bx + room.bw * 0.56, room.by + room.bd * 0.42, 46)
      : iso(room.bx + room.bw * 0.52, room.by + room.bd * 0.62, 40);
    const leftPct = ((cx - VB_X) / VB_W) * 100;
    const topPct = ((cy - VB_Y) / VB_H) * 100;
    const isExpanded = hoveredBed === room.id;
    const col = tierColors(room.tier);

    const statusDot =
      room.tier === "high"
        ? "bg-[#b42318]"
        : room.tier === "elevated"
        ? "bg-[#b55d0c]"
        : room.tier === "low"
        ? "bg-[#275e3e]"
        : "bg-[#8e6d63]";

    return (
      <button
        key={`static-pin-${room.id}`}
        type="button"
        onMouseEnter={() => setHoveredBed(room.id)}
        onMouseLeave={() => setHoveredBed((cur) => (cur === room.id ? null : cur))}
        onFocus={() => setHoveredBed(room.id)}
        onBlur={() => setHoveredBed((cur) => (cur === room.id ? null : cur))}
        style={{
          left: `${leftPct}%`,
          top: `${topPct}%`,
          borderColor: isExpanded ? "#c89988" : room.empty ? "#dcc6bd" : col.pillBorder,
        }}
        className={`absolute -translate-x-1/2 -translate-y-1/2 overflow-hidden border bg-[#fffefb]/96 text-left backdrop-blur-sm transition-all duration-300 ease-[cubic-bezier(0.34,1.36,0.64,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3c241c] ${
          isExpanded
            ? "z-40 w-[268px] -translate-y-[58%] rounded-[22px] px-3.5 py-2.5 shadow-[0_18px_38px_rgba(60,36,28,0.16)]"
            : room.patientName
            ? "z-20 w-[166px] rounded-[18px] px-2 py-1 shadow-[0_4px_12px_rgba(60,36,28,0.09)]"
            : "z-20 w-[124px] rounded-[18px] px-2 py-1 shadow-[0_4px_12px_rgba(60,36,28,0.09)]"
        }`}
      >
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex min-w-0 items-center gap-1.5">
            {isExpanded && room.patientName && (
              <PatientAvatar name={room.patientName} sex={room.sex} age={room.age} size={32} />
            )}
            <div className="min-w-0">
              <div className="flex min-w-0 items-center gap-1.5">
                <span
                  className={`inline-flex h-5 shrink-0 items-center rounded-full px-1.5 font-mono text-[10px] font-bold ${
                    room.empty ? "bg-[#efebe3] text-[#6b5852]" : "bg-[#3c241c] text-[#fffefb]"
                  }`}
                >
                  {room.label}
                </span>
                {room.patientName && (
                  <span className="truncate text-[11px] font-semibold text-[#241a17]">
                    {isExpanded ? room.patientName : shortPatientName(room.patientName, room.label)}
                  </span>
                )}
              </div>
              {isExpanded && room.patientName && (
                <p className="mt-0.5 truncate text-[10.5px] text-[#6b5852]">
                  {room.age != null ? `${room.age}${room.sex ?? ""} · ` : ""}
                  {room.detail}
                </p>
              )}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {!room.empty && <span className={`h-1.5 w-1.5 rounded-full ${statusDot}`} />}
            <span className="text-[10.5px] font-semibold text-[#5c433a]">{room.status}</span>
          </div>
        </div>
        <div
          className={`grid transition-all duration-300 ease-[cubic-bezier(0.34,1.36,0.64,1)] ${
            isExpanded ? "mt-2 grid-rows-[1fr] opacity-100" : "mt-0 grid-rows-[0fr] opacity-0"
          }`}
        >
          <div className="min-h-0 space-y-1 overflow-hidden">
            {!room.patientName && (
              <p className="truncate text-[11px] font-medium text-[#241a17]">{room.detail}</p>
            )}
            <p className="truncate rounded-xl bg-[#f5f2eb] px-2.5 py-1.5 text-[10.5px] text-[#6b5852]">
              {room.note}
            </p>
          </div>
        </div>
      </button>
    );
  };

  const floor2North = FLOOR_2_ROOMS.slice(0, 3);
  const floor2South = FLOOR_2_ROOMS.slice(3);
  const floor3North = FLOOR_3_ROOMS.slice(0, 4);
  const floor3South = FLOOR_3_ROOMS.slice(4);

  return (
    <div className="relative flex min-h-full w-full items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_50%_46%,#fffefb_0%,#f7f4ee_68%,#efebe3_100%)] px-4 py-4 sm:px-6">
      {/* Top-Left Minimal Floating Floor HUD */}
      <div className="absolute left-4 top-4 z-30 flex items-start gap-3 sm:left-6 sm:top-5">
        <div
          role="group"
          aria-label="Hospital floor selector"
          className="flex flex-col items-center gap-0.5 rounded-2xl border border-[#ded8cd] bg-[#fffefb]/92 p-1 shadow-[0_6px_20px_rgba(60,36,28,0.08)] backdrop-blur-sm"
        >
          <button
            type="button"
            aria-label="Floor up"
            onClick={() => cycleFloor(1)}
            className="grid h-6 w-9 place-items-center rounded-lg text-[10px] font-bold text-[#6b5852] transition hover:bg-[#efebe3] hover:text-[#241a17]"
          >
            ▲
          </button>
          {[...FLOORS].reverse().map((f) => {
            const active = floor === f.id;
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setHoveredBed(null);
                  setFloor(f.id);
                }}
                className={`h-7 w-9 rounded-lg font-mono text-[11px] font-bold transition ${
                  active
                    ? "bg-[#3c241c] text-[#fffefb]"
                    : "text-[#6b5852] hover:bg-[#efebe3] hover:text-[#241a17]"
                }`}
              >
                {f.short}
              </button>
            );
          })}
          <button
            type="button"
            aria-label="Floor down"
            onClick={() => cycleFloor(-1)}
            className="grid h-6 w-9 place-items-center rounded-lg text-[10px] font-bold text-[#6b5852] transition hover:bg-[#efebe3] hover:text-[#241a17]"
          >
            ▼
          </button>
        </div>

        <div className="hidden pt-1 sm:block">
          <div className="text-sm font-semibold tracking-tight text-[#241a17]">{activeFloor.name}</div>
          <div className="text-xs text-[#6b5852]">{activeFloor.subtitle}</div>
        </div>
      </div>

      {/* Top-Right Minimal Floating Controls (Risk Summary + 3D Cube Toggle + Return chip) */}
      <div className="absolute right-4 top-4 z-30 flex flex-col items-end gap-2 sm:right-6 sm:top-5">
        {topRightHud}
        {floor !== 1 && (
          <button
            type="button"
            onClick={() => {
              setHoveredBed(null);
              setFloor(1);
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#cbb6aa] bg-[#ede1d8] px-3 text-xs font-semibold text-[#241a17] transition hover:bg-[#e5d6cb]"
          >
            ← Back to Floor 1
          </button>
        )}
      </div>

      {/* Immersive Full-Stage 3D Isometric Diorama (exact aspect match keeps HTML pins locked to SVG) */}
      <div
        key={floor}
        className="relative mx-auto aspect-[780/534] w-[min(100%,1260px,calc((100dvh-84px)*780/534))]"
      >
        <svg
          viewBox={`${VB_X} ${VB_Y} ${VB_W} ${VB_H}`}
          className="block h-full w-full select-none"
          role="region"
          aria-label={`${activeFloor.name} 3D isometric diorama`}
        >
          <defs>
            <filter id="iso-tile-shadow" x="-10%" y="-10%" width="120%" height="130%">
              <feDropShadow dx="0" dy="18" stdDeviation="14" floodColor="#3c241c" floodOpacity="0.14" />
            </filter>
          </defs>

          {/* 1. Whole-Ward 3D Extruded Base Slab (same building footprint across all floors) */}
          <g filter="url(#iso-tile-shadow)">
            <IsoBox
              x={0}
              y={0}
              z={-26}
              dx={500}
              dy={340}
              dz={26}
              top={floor === 1 ? "#f1ede5" : floor === 2 ? "#f0ece4" : "#f2eee7"}
              left="#ddd6ca"
              right="#ccc4b6"
              stroke="rgba(60,36,28,0.18)"
              strokeWidth={1.1}
            />
          </g>

          {/* 2. Corridor Surface */}
          <IsoQuad
            x={6}
            y={floor === 3 ? 138 : 132}
            z={0.3}
            dx={488}
            dy={floor === 3 ? 76 : 76}
            fill="#f8f5ef"
            stroke="#e3ddd3"
            strokeWidth={0.9}
          />
          {[100, 175, 250, 325, 400].map((gx) => {
            const [x1, y1] = iso(gx, floor === 3 ? 140 : 134, 0.5);
            const [x2, y2] = iso(gx, floor === 3 ? 212 : 206, 0.5);
            return <line key={gx} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#efe0d9" strokeWidth="1" />;
          })}

          {/* 3. Cutaway Outer Back Walls */}
          <IsoBox x={0} y={0} z={0} dx={500} dy={7} dz={54} top="#fffefb" left="#f2e2db" right="#dfc9c0" />
          <IsoBox x={0} y={7} z={0} dx={7} dy={333} dz={54} top="#fffefb" left="#e9d7cf" right="#e1ccc3" />
          {/* Architectural windows along back wall (spaced to match each floor's room cadence) */}
          {(floor === 2 ? [40, 206, 372] : [32, 154, 276, 398]).map((wx) => (
            <polygon
              key={wx}
              points={pts([
                [wx, 7.2, 26],
                [wx + (floor === 2 ? 96 : 74), 7.2, 26],
                [wx + (floor === 2 ? 96 : 74), 7.2, 45],
                [wx, 7.2, 45],
              ])}
              fill="#fffdf9"
              stroke="#d8d1c5"
              strokeWidth="1"
            />
          ))}

          {/* 4–6. Floor-specific Architectural Layout */}
          {floor === 1 && (
            <>
              {westBeds.map((bed, idx) => renderRoom3D(bed, "west", idx))}
              <IsoNursesStation hasUrgent={hasUrgent} />
              {eastBeds.map((bed, idx) => renderRoom3D(bed, "east", idx))}
            </>
          )}

          {floor === 2 && (
            <>
              {floor2North.map((room, idx) => renderStaticRoom3D(room, true, idx))}
              {/* Floor 2 Central Island Telemetry Hub */}
              <g>
                <IsoQuad x={182} y={148} z={0.8} dx={138} dy={46} fill="rgba(60,36,28,0.11)" />
                <IsoBox x={180} y={146} z={0.8} dx={134} dy={44} dz={20} top="#fffefb" left="#644b42" right="#4a362f" />
                <IsoBox x={178} y={144} z={20.8} dx={138} dy={48} dz={3} top="#fffefb" left="#eddcd5" right="#dfc8bf" />
                {[196, 236, 276].map((mx) => (
                  <IsoBox key={mx} x={mx} y={158} z={23.8} dx={16} dy={10} dz={10} top="#4a322a" left="#241a17" right="#3c241c" />
                ))}
                <g transform={topFaceMatrix(348, 178, 1)}>
                  <text
                    x="0"
                    y="0"
                    fill="#9e867d"
                    fontSize="11.5"
                    fontWeight="700"
                    letterSpacing="4"
                    fontFamily="var(--font-geist-mono), ui-monospace, monospace"
                  >
                    TELEMETRY 2F
                  </text>
                </g>
              </g>
              {floor2South.map((room, idx) => renderStaticRoom3D(room, false, idx))}
            </>
          )}

          {floor === 3 && (
            <>
              {floor3North.map((room, idx) => renderStaticRoom3D(room, true, idx))}
              {/* Floor 3 East-End Gallery Desk + Sunlit Promenade */}
              <g>
                <g transform={topFaceMatrix(72, 182, 1)}>
                  <text
                    x="0"
                    y="0"
                    fill="#9e867d"
                    fontSize="11.5"
                    fontWeight="700"
                    letterSpacing="4"
                    fontFamily="var(--font-geist-mono), ui-monospace, monospace"
                  >
                    CARDIAC OBS 3F
                  </text>
                </g>
                <IsoQuad x={386} y={154} z={0.8} dx={84} dy={44} fill="rgba(60,36,28,0.10)" />
                <IsoBox x={384} y={152} z={0.8} dx={80} dy={42} dz={20} top="#fffefb" left="#644b42" right="#4a362f" />
                <IsoBox x={382} y={150} z={20.8} dx={84} dy={46} dz={3} top="#fffefb" left="#eddcd5" right="#dfc8bf" />
                <IsoBox x={408} y={162} z={23.8} dx={18} dy={10} dz={10} top="#4a322a" left="#241a17" right="#3c241c" />
              </g>
              {floor3South.map((room, idx) => renderStaticRoom3D(room, false, idx))}
            </>
          )}

          {/* 7. Low Architectural Cutaway Curb along Front Edges */}
          <IsoBox x={0} y={335} z={0} dx={500} dy={5} dz={7} top="#fffefb" left="#e5d2ca" right="#d6bfb5" />
          <IsoBox x={495} y={7} z={0} dx={5} dy={328} dz={7} top="#fffefb" left="#e5d2ca" right="#d6bfb5" />
        </svg>

        {/* 8. HTML Amoeba-Morphing Labels Overlay */}
        <div className="pointer-events-none absolute inset-0 [&>button]:pointer-events-auto">
          {floor === 1 && (
            <>
              {westBeds.map((bed, idx) => renderMorphPin(bed, "west", idx))}
              {eastBeds.map((bed, idx) => renderMorphPin(bed, "east", idx))}
            </>
          )}
          {floor === 2 && (
            <>
              {floor2North.map((room) => renderStaticMorphPin(room, true))}
              {floor2South.map((room) => renderStaticMorphPin(room, false))}
            </>
          )}
          {floor === 3 && (
            <>
              {floor3North.map((room) => renderStaticMorphPin(room, true))}
              {floor3South.map((room) => renderStaticMorphPin(room, false))}
            </>
          )}
        </div>
      </div>

      {/* Bottom-Left Floating Hospital-Code "See First" Clinical Callout (Floor 1) */}
      {floor === 1 && topPatient && topTriage && (
        <button
          type="button"
          onClick={() => onSelect?.(topPatient.id)}
          onMouseEnter={() => setHoveredBed(topPatient.bed)}
          onMouseLeave={() => setHoveredBed((cur) => (cur === topPatient.bed ? null : cur))}
          onFocus={() => setHoveredBed(topPatient.bed)}
          onBlur={() => setHoveredBed((cur) => (cur === topPatient.bed ? null : cur))}
          aria-label={`See first: Priority #1, Bed ${topPatient.bed}, ${topPatient.name ?? "patient"}, ${topTriage.code} ${topTriage.label}, MI risk ${formatPct(topPatient.model?.probability)}`}
          className={`group absolute bottom-4 left-4 z-30 flex max-w-[calc(100%-2rem)] items-center gap-3 rounded-2xl border border-[#d8d1c5] bg-[#fffefb]/95 px-3.5 py-2.5 text-left shadow-[0_10px_28px_rgba(60,36,28,0.11)] backdrop-blur-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-[#3c241c] hover:shadow-[0_14px_32px_rgba(60,36,28,0.16)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3c241c] sm:bottom-5 sm:left-6 ${
            (topPatient.model?.probability ?? 0) > 0.8 && unackedAlerts(topPatient).length > 0
              ? "[--flash:#f8d3cc] tile-flash"
              : ""
          }`}
        >
          <span
            className={`inline-flex shrink-0 flex-col items-center justify-center rounded-xl px-2.5 py-1.5 font-mono leading-none ${topTriage.rank1Bg} ${topTriage.rank1Text}`}
          >
            <span className="text-[9px] font-semibold uppercase tracking-wider opacity-85">See 1st</span>
            <span className="mt-0.5 text-sm font-bold">#1</span>
          </span>

          <PatientAvatar name={topPatient.name} sex={topPatient.sex} age={topPatient.age} size={34} />

          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="rounded bg-[#3c241c] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#fffefb]">
                Bed {topPatient.bed}
              </span>
              <span className="truncate text-[13px] font-semibold text-[#241a17]">
                {topPatient.name ?? `Bed ${topPatient.bed}`}
              </span>
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${topTriage.badgeCls}`}>
                {topTriage.code} · {topTriage.label}
              </span>
            </div>
            <p className="mt-0.5 truncate text-[11px] text-[#6b5852]">
              {topPatient.admissionReason || "Inpatient"}
              {topPatient.model?.topDrivers?.[0]
                ? ` · ${topPatient.model.topDrivers[0].feature}`
                : ""}
            </p>
          </div>

          <div className="ml-1 flex shrink-0 items-center gap-2 border-l border-[#e3ddd3] pl-3">
            <span className={`font-mono text-lg font-bold tracking-tight ${topTriage.pctText}`}>
              {formatPct(topPatient.model?.probability)}
            </span>
            <span className="text-xs font-semibold text-[#3c241c] transition-transform group-hover:translate-x-0.5">
              →
            </span>
          </div>
        </button>
      )}
    </div>
  );
}
