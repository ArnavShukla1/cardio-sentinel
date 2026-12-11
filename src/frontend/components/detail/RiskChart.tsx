"use client";

import { useState } from "react";
import type { RiskPoint } from "@/shared/types";
import { ALERT_THRESHOLD } from "@/shared/risk";
import { bandLevel, formatClock, formatPct } from "@/frontend/lib/api";

export function RiskChart({ history }: { history: RiskPoint[] }) {
  const [hover, setHover] = useState<number | null>(null);

  if (!history.length) {
    return (
      <div className="rounded-xl border border-dashed border-[#d8d1c5] bg-[#faf8f4] px-5 py-8 text-center text-[15px] text-[#5c4b45]">
        No risk scores recorded yet.
      </div>
    );
  }

  const W = 460;
  const H = 172;
  const L = 46;
  const R = 28;
  const T = 18;
  const B = 28;
  const plotW = W - L - R;
  const plotH = H - T - B;

  const maxProb = Math.max(ALERT_THRESHOLD * 1.6, ...history.map((h) => h.probability), 0.25);
  const yMax = maxProb > 0.5 ? 1 : Math.min(1, Math.ceil(maxProb * 10) / 10);

  const times = history.map((h) => new Date(h.at).getTime());
  const tMin = Math.min(...times);
  const tMax = Math.max(...times);
  const tSpan = Math.max(1, tMax - tMin);

  const xOf = (idx: number) =>
    history.length === 1 ? L + plotW * 0.5 : L + ((times[idx] - tMin) / tSpan) * plotW;
  const yOf = (p: number) => T + (1 - Math.min(yMax, Math.max(0, p)) / yMax) * plotH;

  const pts = history.map((h, i) => [xOf(i), yOf(h.probability)] as const);
  const path = pts.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const threshY = yOf(ALERT_THRESHOLD);
  const yTicks = [0, yMax / 2, yMax];

  const active = hover !== null ? history[hover] : null;

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="block h-auto w-full select-none"
        role="img"
        aria-label="MI risk probability over time"
      >
        <rect x={L} y={T} width={plotW} height={Math.max(0, threshY - T)} fill="rgba(200,51,34,0.06)" />
        {yTicks.map((val) => {
          const y = yOf(val);
          return (
            <g key={val}>
              <line x1={L} x2={L + plotW} y1={y} y2={y} stroke="rgba(36,26,23,0.10)" />
              <text x={L - 8} y={y + 4} textAnchor="end" className="fill-[#5c4b45] font-mono text-[11px]">
                {formatPct(val)}
              </text>
            </g>
          );
        })}

        <line x1={L} x2={L + plotW} y1={threshY} y2={threshY} stroke="#9b847c" strokeDasharray="4 4" />
        <text x={L + 6} y={Math.max(T + 11, threshY - 5)} className="fill-[#5c4b45] font-mono text-[11px]">
          Alert threshold {formatPct(ALERT_THRESHOLD)}
        </text>

        {history.length > 1 && (
          <path d={path} fill="none" stroke="#241a17" strokeWidth={2.5} strokeLinejoin="round" />
        )}

        {pts.map(([x, y], i) => {
          const level = bandLevel(history[i].probability);
          const fill = level === "high" ? "#c83322" : level === "elevated" ? "#b86e00" : "#4f8c66";
          return (
            <g key={history[i].at + i}>
              <circle
                cx={x}
                cy={y}
                r={hover === i ? 7 : 5.5}
                fill={fill}
                stroke="#fffefb"
                strokeWidth={2.5}
                className="cursor-pointer"
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
              />
              {(i === 0 || i === history.length - 1) && (
                <text x={x} y={H - 6} textAnchor="middle" className="fill-[#5c4b45] font-mono text-[11px]">
                  {formatClock(history[i].at)}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {active && (
        <div className="pointer-events-none absolute right-2 top-1 rounded-lg bg-[#241a17] px-3 py-1.5 text-sm text-[#fffefb] shadow-sm">
          <span className="font-mono font-semibold tabular-nums">{formatPct(active.probability)}</span>{" "}
          <span className="text-[#d8cdc7]">at {formatClock(active.at)}</span>
        </div>
      )}
    </div>
  );
}
