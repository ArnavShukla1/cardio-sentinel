"use client";

import type { BodyRegionId } from "@/shared/bodyMap";

export type Side = "front" | "back";

interface Hotspot {
  id: BodyRegionId;
  /** percentage coordinates on /body-map.jpg (572x632, front left half, back right half) */
  x: number;
  y: number;
}

// Front faces viewer (patient's left is viewer's right); back faces away (patient's left is viewer's left).
const HOTSPOTS: Hotspot[] = [
  { id: "head", x: 27.6, y: 10.5 },
  { id: "jaw_neck", x: 27.6, y: 17.8 },
  { id: "chest_right", x: 21.5, y: 27.8 },
  { id: "chest_center", x: 27.6, y: 28.5 },
  { id: "chest_left", x: 33.8, y: 27.8 },
  { id: "shoulder_right", x: 16.8, y: 24.5 },
  { id: "shoulder_left", x: 38.4, y: 24.5 },
  { id: "arm_right", x: 14.8, y: 36.8 },
  { id: "arm_left", x: 40.4, y: 36.8 },
  { id: "upper_abdomen", x: 27.6, y: 38.5 },
  { id: "lower_abdomen", x: 27.6, y: 47.0 },
  { id: "neck_back", x: 73.2, y: 18.0 },
  { id: "back_upper_left", x: 68.5, y: 27.0 },
  { id: "back_upper_right", x: 78.0, y: 27.0 },
  { id: "back_lower", x: 73.2, y: 44.5 },
];

export function BodyMap({
  selected,
  onToggle,
  labels,
  frontLabel = "Front",
  backLabel = "Back",
}: {
  selected: readonly string[];
  onToggle: (id: BodyRegionId) => void;
  labels: Record<BodyRegionId, string>;
  frontLabel?: string;
  backLabel?: string;
}) {
  return (
    <div className="flex flex-col items-center gap-3">
      <div
        role="group"
        aria-label="Interactive front and back anatomical body map"
        className="relative w-full max-w-[440px] overflow-hidden rounded-2xl border border-stone-200 bg-white select-none"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/body-map.jpg"
          alt="Front and back anatomical body map"
          className="block h-auto w-full"
          draggable={false}
        />

        <span className="pointer-events-none absolute bottom-2 left-[27%] -translate-x-1/2 rounded-full border border-stone-200 bg-white/90 px-2.5 py-0.5 text-xs font-semibold text-stone-600">
          {frontLabel}
        </span>
        <span className="pointer-events-none absolute bottom-2 left-[73%] -translate-x-1/2 rounded-full border border-stone-200 bg-white/90 px-2.5 py-0.5 text-xs font-semibold text-stone-600">
          {backLabel}
        </span>

        {HOTSPOTS.map((h) => {
          const active = selected.includes(h.id);
          return (
            <button
              key={h.id}
              type="button"
              onClick={() => onToggle(h.id)}
              aria-label={labels[h.id]}
              aria-pressed={active}
              title={labels[h.id]}
              style={{ left: `${h.x}%`, top: `${h.y}%` }}
              className={`group absolute grid h-8 w-8 -translate-x-1/2 -translate-y-1/2 touch-manipulation place-items-center rounded-full border-2 transition ${
                active
                  ? "z-20 border-[#c83322] bg-[#c83322]/30 shadow-[0_0_0_5px_rgba(200,51,34,0.18)]"
                  : "z-10 border-stone-800/25 bg-white/55 hover:z-30 hover:scale-110 hover:border-[#c83322] hover:bg-[#c83322]/20"
              }`}
            >
              <span
                className={`rounded-full transition ${
                  active ? "h-3.5 w-3.5 bg-[#c83322]" : "h-2.5 w-2.5 bg-stone-700/45 group-hover:bg-[#c83322]"
                }`}
              />
              <span
                className={`pointer-events-none absolute bottom-[115%] left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-stone-900 px-2 py-0.5 text-[11px] font-medium text-white transition ${
                  active ? "opacity-100" : "opacity-0 group-hover:opacity-100"
                }`}
              >
                {labels[h.id]}
              </span>
            </button>
          );
        })}
      </div>

      {selected.length > 0 && (
        <div className="flex flex-wrap justify-center gap-1.5">
          {selected.map((id) => (
            <span
              key={id}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#efb8b0] bg-[#fff1ef] px-3 py-1 text-xs font-semibold text-[#a22417]"
            >
              {labels[id as BodyRegionId] ?? id}
              <button
                type="button"
                aria-label={`Remove ${labels[id as BodyRegionId] ?? id}`}
                onClick={() => onToggle(id as BodyRegionId)}
                className="text-sm leading-none hover:text-stone-900"
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
