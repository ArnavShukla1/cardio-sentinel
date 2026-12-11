"use client";

import type { BodyRegionId } from "@/shared/bodyMap";

export type Side = "front" | "back";

type Shape =
  | { id: BodyRegionId; kind: "circle"; cx: number; cy: number; r: number }
  | { id: BodyRegionId; kind: "ellipse"; cx: number; cy: number; rx: number; ry: number }
  | { id: BodyRegionId; kind: "rect"; x: number; y: number; w: number; h: number; rx: number };

// Front view faces the viewer, so the patient's left is on the viewer's right. Back view: left is on the left.
const SHAPES: Record<Side, Shape[]> = {
  front: [
    { id: "head", kind: "circle", cx: 100, cy: 38, r: 24 },
    { id: "jaw_neck", kind: "rect", x: 86, y: 54, w: 28, h: 22, rx: 8 },
    { id: "arm_right", kind: "rect", x: 35, y: 104, w: 20, h: 132, rx: 10 },
    { id: "arm_left", kind: "rect", x: 145, y: 104, w: 20, h: 132, rx: 10 },
    { id: "chest_right", kind: "rect", x: 70, y: 80, w: 21, h: 50, rx: 9 },
    { id: "chest_center", kind: "rect", x: 91, y: 80, w: 18, h: 50, rx: 6 },
    { id: "chest_left", kind: "rect", x: 109, y: 80, w: 21, h: 50, rx: 9 },
    { id: "shoulder_right", kind: "ellipse", cx: 57, cy: 90, rx: 13, ry: 12 },
    { id: "shoulder_left", kind: "ellipse", cx: 143, cy: 90, rx: 13, ry: 12 },
    { id: "upper_abdomen", kind: "rect", x: 70, y: 132, w: 60, h: 36, rx: 12 },
    { id: "lower_abdomen", kind: "rect", x: 68, y: 170, w: 64, h: 34, rx: 14 },
  ],
  back: [
    { id: "head", kind: "circle", cx: 100, cy: 38, r: 24 },
    { id: "neck_back", kind: "rect", x: 86, y: 54, w: 28, h: 22, rx: 8 },
    { id: "arm_left", kind: "rect", x: 35, y: 104, w: 20, h: 132, rx: 10 },
    { id: "arm_right", kind: "rect", x: 145, y: 104, w: 20, h: 132, rx: 10 },
    { id: "back_upper_left", kind: "rect", x: 70, y: 80, w: 30, h: 56, rx: 10 },
    { id: "back_upper_right", kind: "rect", x: 100, y: 80, w: 30, h: 56, rx: 10 },
    { id: "shoulder_left", kind: "ellipse", cx: 57, cy: 90, rx: 13, ry: 12 },
    { id: "shoulder_right", kind: "ellipse", cx: 143, cy: 90, rx: 13, ry: 12 },
    { id: "back_lower", kind: "rect", x: 68, y: 138, w: 64, h: 66, rx: 14 },
  ],
};

const SILHOUETTE =
  "M88,62 L112,62 L113,74 C130,76 146,80 152,92 C158,104 160,130 162,160 L166,232 C167,242 160,246 155,240 L150,170 L146,120 L142,140 C141,168 140,186 138,204 L136,250 L132,380 C131,390 118,390 117,380 L106,244 L94,244 L83,380 C82,390 69,390 68,380 L64,250 L62,204 C60,186 59,168 58,140 L54,120 L50,170 L45,240 C40,246 33,242 34,232 L38,160 C40,130 42,104 48,92 C54,80 70,76 87,74 Z";

export function BodyMap({
  side,
  selected,
  onToggle,
  labels,
}: {
  side: Side;
  selected: readonly string[];
  onToggle: (id: BodyRegionId) => void;
  labels: Record<BodyRegionId, string>;
}) {
  return (
    <svg viewBox="0 0 200 395" className="mx-auto block h-[min(52vh,460px)] w-auto touch-manipulation select-none" role="group">
      <circle cx={100} cy={38} r={24} fill="#EFE4D8" />
      <path d={SILHOUETTE} fill="#EFE4D8" />
      {side === "back" && <path d="M100,80 L100,204" stroke="#E2D3C3" strokeWidth={1.5} strokeLinecap="round" />}
      {SHAPES[side].map((s) => {
        const on = selected.includes(s.id);
        const common = {
          role: "button",
          tabIndex: 0,
          "aria-label": labels[s.id],
          "aria-pressed": on,
          onClick: () => onToggle(s.id),
          onKeyDown: (e: React.KeyboardEvent) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onToggle(s.id);
            }
          },
          className: `cursor-pointer outline-none transition-colors duration-150 focus-visible:stroke-[#2B2622] ${
            on ? "fill-[#E07A5F]/45 stroke-[#C8553D]" : "fill-transparent stroke-[#D9C7B5] hover:fill-[#E07A5F]/15"
          }`,
          strokeWidth: on ? 2 : 1,
          strokeDasharray: on ? undefined : "3 3",
        };
        if (s.kind === "circle") return <circle key={s.id} cx={s.cx} cy={s.cy} r={s.r} {...common} />;
        if (s.kind === "ellipse") return <ellipse key={s.id} cx={s.cx} cy={s.cy} rx={s.rx} ry={s.ry} {...common} />;
        return <rect key={s.id} x={s.x} y={s.y} width={s.w} height={s.h} rx={s.rx} {...common} />;
      })}
    </svg>
  );
}
