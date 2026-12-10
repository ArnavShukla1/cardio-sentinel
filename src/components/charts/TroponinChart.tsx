/**
 * hs-Troponin T progression chart (pure SVG, no chart library).
 * Shows only results visible at the current simulated time; the repeat
 * result animates in and is highlighted when it becomes available.
 */
import type { LabResult } from "../../types/domain";
import { fmtClock } from "../../lib/format";

const T0 = Date.UTC(2026, 11, 10, 8, 0); // chart starts at 08:00
const T1 = Date.UTC(2026, 11, 10, 13, 0); // chart ends at 13:00
const V_MAX = 400;

export function TroponinChart({ labs }: { labs: LabResult[] }) {
  const points = labs
    .filter((l) => l.name.startsWith("hs-Troponin"))
    .sort((a, b) => a.resultedAt - b.resultedAt);

  const W = 340;
  const H = 130;
  const px = (t: number): number => ((t - T0) / (T1 - T0)) * (W - 44) + 36;
  const py = (v: number): number => H - 24 - (Math.min(v, V_MAX) / V_MAX) * (H - 48);

  const hasDelta = points.length >= 2;
  const last = points[points.length - 1];

  return (
    <figure className="w-full">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        role="img"
        aria-label="hs-Troponin T progression over time"
      >
        {/* gridlines */}
        {[0, 100, 200, 300, 400].map((v) => (
          <g key={v}>
            <line x1={36} x2={W - 8} y1={py(v)} y2={py(v)} stroke="#EEF2F6" strokeWidth={1} />
            <text x={30} y={py(v) + 3} textAnchor="end" fontSize={8} fill="#94A3B8">
              {v}
            </text>
          </g>
        ))}
        {/* time ticks */}
        {[8, 9, 10, 11, 12, 13].map((h) => (
          <text key={h} x={px(Date.UTC(2026, 11, 10, h))} y={H - 8} textAnchor="middle" fontSize={8} fill="#94A3B8">
            {`${String(h).padStart(2, "0")}:00`}
          </text>
        ))}

        {/* reference line at 14 ng/L (lab-configured, synthetic) */}
        <line x1={36} x2={W - 8} y1={py(14)} y2={py(14)} stroke="#94A3B8" strokeWidth={1} strokeDasharray="3 3" />
        <text x={W - 10} y={py(14) - 3} textAnchor="end" fontSize={7.5} fill="#94A3B8">
          lab ref &lt; 14
        </text>

        {/* connecting line when a delta exists */}
        {hasDelta && (
          <line
            x1={px(points[0].resultedAt)}
            y1={py(points[0].value)}
            x2={px(points[1].resultedAt)}
            y2={py(points[1].value)}
            stroke="#E11D48"
            strokeWidth={2}
            strokeDasharray="1 0"
          />
        )}

        {points.map((p, i) => (
          <g key={p.id} className={i === points.length - 1 && hasDelta ? "animate-fade-up" : undefined}>
            <circle
              cx={px(p.resultedAt)}
              cy={py(p.value)}
              r={4.5}
              fill={i === points.length - 1 && hasDelta ? "#E11D48" : "#7C3AED"}
              stroke="white"
              strokeWidth={1.5}
            />
            <text
              x={px(p.resultedAt)}
              y={py(p.value) - 9}
              textAnchor="middle"
              fontSize={9}
              fontWeight={600}
              fill="#0F172A"
            >
              {p.value}
            </text>
            <text x={px(p.resultedAt)} y={py(p.value) + 16} textAnchor="middle" fontSize={7.5} fill="#64748B">
              {fmtClock(p.resultedAt)}
            </text>
          </g>
        ))}
      </svg>
      {last && (
        <figcaption className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-ink-500">
          hs-Troponin T in ng/L · synthetic demo values · lab reference range is a synthetic demo
          configuration
          {hasDelta && last.priorValue !== undefined && (
            <span className="font-semibold text-rose-600">
              Δ +{Math.round(last.value - last.priorValue)} ng/L since 09:05
            </span>
          )}
        </figcaption>
      )}
    </figure>
  );
}
