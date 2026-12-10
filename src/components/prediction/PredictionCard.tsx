/**
 * PredictionCard — the preserved admission-time MI prediction, its simulated
 * explainability, and an explicit separation from post-admission observations.
 */
import { FileWarning, Lock, ShieldQuestion } from "lucide-react";
import { useAppStore } from "../../store/useAppStore";
import { fmtClock } from "../../lib/format";
import { Badge, Card, CardHeader, DemoNote, SectionLabel } from "../ui";

export function PredictionCard() {
  const prediction = useAppStore((s) => s.prediction);

  const pct = Math.round(prediction.probability * 100);
  const bandTone = prediction.riskBand === "high" ? "critical" : prediction.riskBand === "enhanced" ? "watch" : "ok";

  return (
    <Card highlight>
      <CardHeader
        title="Admission-time MI prediction — preserved"
        subtitle={`Generated once at admission (${fmtClock(prediction.generatedAt)}) from admission-time features only. Post-admission observations never alter it.`}
        icon={<Lock size={15} className="text-amber-500" />}
        actions={
          <Badge tone={bandTone as "critical" | "watch" | "ok"}>
            {prediction.bandLabel}
          </Badge>
        }
      />
      <div className="px-5 py-4">
        {/* gauge */}
        <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
          <div>
            <SectionLabel>{`${prediction.horizonHours}-hour MI probability`}</SectionLabel>
            <div className="mt-1 flex items-baseline gap-2">
              <p className="text-4xl font-bold tabular-nums tracking-tight text-ink-900">
                {pct}
                <span className="text-lg text-ink-500">%</span>
              </p>
              <Badge>simulated model output</Badge>
            </div>
            <p className="mt-1 text-[11px] text-ink-500">
              {prediction.modelId} · demo value, not a real model estimate
            </p>
          </div>
          {/* probability bar */}
          <div className="min-w-48 flex-1 pb-1">
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-amber-500"
                style={{ width: `${pct}%` }}
              />
            </div>
            <div className="mt-1 flex justify-between text-[10px] uppercase tracking-wide text-slate-400">
              <span>0%</span>
              <span>50%</span>
              <span>100%</span>
            </div>
          </div>
        </div>

        <DemoNote>
          <strong>Preserved by design.</strong> {prediction.immutableNote} The 09:05 troponin (a
          post-admission observation) is deliberately <em>not</em> part of this output and is tracked
          separately below.
        </DemoNote>

        {/* explainability */}
        <div className="mt-4">
          <SectionLabel>Simulated feature attribution — why the model scored this way</SectionLabel>
          <ul className="mt-2 space-y-2.5">
            {prediction.features.map((f) => (
              <li key={f.id} className="flex items-center gap-3">
                <div className="w-40 shrink-0 truncate text-right text-xs font-medium text-ink-700 sm:w-56">
                  {f.label}
                </div>
                <div className="relative h-2 flex-1 rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full ${f.isDataGap ? "bg-slate-300" : "bg-brand-500"}`}
                    style={{ width: `${Math.max(f.contribution * 100, 3)}%` }}
                  />
                </div>
                <div className="w-24 shrink-0 text-right">
                  {f.isDataGap ? (
                    <Badge tone="watch">
                      <ShieldQuestion size={10} /> data gap
                    </Badge>
                  ) : (
                    <span className="text-[11px] tabular-nums text-ink-500">
                      +{(f.contribution * 100).toFixed(0)}%
                    </span>
                  )}
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-relaxed text-ink-500">
            <FileWarning size={13} className="mt-0.5 shrink-0 text-slate-400" />
            Attributions are simulated for demonstration and sum to the model’s band, not its exact
            probability. Data gaps are surfaced to the Missing information panel for follow-up.
          </p>
        </div>
      </div>
    </Card>
  );
}
