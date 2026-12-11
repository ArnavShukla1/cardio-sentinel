"use client";

import type { BodyRegionId } from "@/shared/bodyMap";

export type Side = "front" | "back";

interface Hotspot {
  id: BodyRegionId;
  /** percentage coordinates on /body-map.jpg (1024x1024, front left half, back right half) */
  x: number;
  y: number;
}

// Front faces viewer (patient's left is viewer's right); back faces away (patient's left is viewer's left).
const HOTSPOTS: Hotspot[] = [
  { id: "head", x: 29.4, y: 12.2 },
  { id: "jaw_neck", x: 29.4, y: 20.5 },
  { id: "chest_right", x: 23.6, y: 30.5 },
  { id: "chest_center", x: 29.4, y: 30.8 },
  { id: "chest_left", x: 35.2, y: 30.5 },
  { id: "shoulder_right", x: 19.6, y: 26.2 },
  { id: "shoulder_left", x: 39.2, y: 26.2 },
  { id: "arm_right", x: 17.6, y: 40.5 },
  { id: "arm_left", x: 41.2, y: 40.5 },
  { id: "upper_abdomen", x: 29.4, y: 39.5 },
  { id: "lower_abdomen", x: 29.4, y: 48.5 },
  { id: "neck_back", x: 70.6, y: 20.5 },
  { id: "back_upper_left", x: 65.2, y: 30.0 },
  { id: "back_upper_right", x: 76.0, y: 30.0 },
  { id: "back_lower", x: 70.6, y: 45.8 },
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
    <div className="flex flex-col items-center gap-3.5">
      <div
        role="group"
        aria-label="Interactive front and back anatomical body map"
        className="relative aspect-square w-full max-w-[480px] overflow-hidden rounded-2xl border border-[#e8d6cf] bg-white select-none"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/body-map.jpg"
          alt="Front and back clinical body diagram"
          width={1024}
          height={1024}
          className="block h-full w-full object-contain"
          draggable={false}
        />

        <span className="pointer-events-none absolute bottom-3 left-[29.4%] -translate-x-1/2 rounded-full border border-[#e8d6cf] bg-[#fffbf9]/95 px-3 py-1 text-sm font-medium text-[#5c433a]">
          {frontLabel}
        </span>
        <span className="pointer-events-none absolute bottom-3 left-[70.6%] -translate-x-1/2 rounded-full border border-[#e8d6cf] bg-[#fffbf9]/95 px-3 py-1 text-sm font-medium text-[#5c433a]">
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
              className={`group absolute grid h-9 w-9 -translate-x-1/2 -translate-y-1/2 touch-manipulation place-items-center rounded-full border-[1.5px] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8e4a36] ${
                active
                  ? "z-20 border-[#b42318] bg-[#b42318]/20 shadow-[0_0_0_5px_rgba(180,35,24,0.16)]"
                  : "z-10 border-[#8e6d63]/45 bg-[#fffbf9]/85 hover:z-30 hover:scale-110 hover:border-[#b42318] hover:bg-[#b42318]/15"
              }`}
            >
              <span
                className={`rounded-full transition ${
                  active ? "h-3.5 w-3.5 bg-[#b42318]" : "h-2.5 w-2.5 bg-[#6b5852]/60 group-hover:bg-[#b42318]"
                }`}
              />
              <span
                className={`pointer-events-none absolute bottom-[118%] left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-[#3c241c] px-2.5 py-1 text-xs font-medium text-[#fffbf9] transition ${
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
        <div className="flex flex-wrap justify-center gap-2">
          {selected.map((id) => (
            <span
              key={id}
              className="inline-flex min-h-[38px] items-center gap-2 rounded-full border border-[#e6c4be] bg-[#fef3f2] px-3.5 py-1.5 text-sm font-semibold text-[#b42318]"
            >
              {labels[id as BodyRegionId] ?? id}
              <button
                type="button"
                aria-label={`Remove ${labels[id as BodyRegionId] ?? id}`}
                onClick={() => onToggle(id as BodyRegionId)}
                className="grid h-6 w-6 place-items-center rounded-full text-base leading-none hover:bg-[#b42318]/10 hover:text-stone-900"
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
