"use client";

import { useState } from "react";
import type { Patient } from "@/shared/types";
import { riskLevel } from "@/shared/risk";
import {
  TIER_LABEL,
  formatPct,
  isNonCardiacMismatch,
  latestActivityIso,
  patientTitle,
  recentDeltaPct,
  unackedAlerts,
} from "@/frontend/lib/api";

/** Default Right Pane: Prioritized "See next" queue sorted by alerts, MI risk, and recent rise. */
export function RiskQueue({
  patients = [],
  lastSeen = {},
  onSelect,
  onAckAlert,
}: {
  patients?: Patient[];
  lastSeen?: Record<string, string>;
  onSelect?: (id: string) => void;
  onAckAlert?: (alertId: string) => void;
}) {
  const [filter, setFilter] = useState<"all" | "urgent">("all");

  const urgencyScore = (p: Patient) => {
    const al = unackedAlerts(p);
    const hasRed = al.some((a) => a.reason === "red_flag") ? 1000 : 0;
    const hasAlert = al.length > 0 ? 500 : 0;
    const prob = (p.model?.probability ?? -0.01) * 100;
    const rise = Math.max(0, recentDeltaPct(p)) * 1.5;
    return hasRed + hasAlert + prob + rise;
  };

  const sorted = [...patients].sort((a, b) => urgencyScore(b) - urgencyScore(a));
  const needsAttention = (p: Patient) => {
    const level = riskLevel(p.model?.probability);
    return level === "high" || level === "elevated" || unackedAlerts(p).length > 0;
  };
  const urgentCount = sorted.filter(needsAttention).length;
  const visible = filter === "urgent" ? sorted.filter(needsAttention) : sorted;
  const pinned = sorted.filter((p) => unackedAlerts(p).length > 0);

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col">
      <header className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#e8d6cf] bg-[#fffbf9] px-4 py-3 @[520px]:px-6 @[520px]:py-3.5">
        <h1 className="text-lg font-semibold text-[#241a17]">See next</h1>
        <div
          className="inline-flex shrink-0 rounded-xl border border-[#e8d6cf] bg-[#f5e5df] p-0.5"
          role="group"
          aria-label="Filter queue"
        >
          <button
            type="button"
            onClick={() => setFilter("all")}
            className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition @[480px]:px-3 ${
              filter === "all" ? "bg-[#fbdad0] text-[#3e1d13]" : "text-[#6b5852] hover:text-[#241a17]"
            }`}
          >
            All ({sorted.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter("urgent")}
            className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition @[480px]:px-3 ${
              filter === "urgent" ? "bg-[#fbdad0] text-[#3e1d13]" : "text-[#6b5852] hover:text-[#241a17]"
            }`}
          >
            Needs attention ({urgentCount})
          </button>
        </div>
      </header>

      {pinned.length > 0 && (
        <div className="px-4 pt-3 @[520px]:px-6" role="region" aria-label="Unacknowledged alerts">
          <div className="max-h-40 divide-y divide-[#efd6d1] overflow-y-auto rounded-xl border border-[#e5b3ae] bg-[#fff5f4]">
            {pinned.map((p) => {
              const al = unackedAlerts(p);
              const latest = al[al.length - 1];
              const red = al.some((a) => a.reason === "red_flag");
              return (
                <div
                  key={p.id}
                  className={`flex flex-wrap items-center gap-2.5 px-3.5 py-2 text-xs ${
                    red ? "bg-[#b42318] text-white" : "text-[#8a1f16]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelect?.(p.id)}
                    className="min-w-0 flex-1 truncate text-left"
                  >
                    <span className="font-mono font-semibold">Bed {p.bed}</span>
                    <span className="mx-1.5 opacity-50">·</span>
                    <span>{latest.message}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onAckAlert?.(latest.id)}
                    className="h-7 shrink-0 rounded-md border border-[#dfcac2] bg-[#fffbf9] px-2.5 text-xs font-medium text-[#3c241c] transition hover:border-[#cbb0a6] hover:bg-[#f5e5df]"
                  >
                    Acknowledge
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3.5 @[520px]:px-6 @[520px]:py-4">
        {visible.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#dfc8bf] bg-[#fffbf9] px-6 py-10 text-center text-sm text-[#6b5852]">
            {filter === "urgent" ? "No patients currently require urgent attention." : "No patients admitted yet."}
          </div>
        ) : (
          <ol className="flex min-w-0 flex-col gap-2">
            {visible.map((p, idx) => {
              const tier = riskLevel(p.model?.probability);
              const alerts = unackedAlerts(p);
              const lastIso = latestActivityIso(p);
              const isNew = !!lastIso && (!lastSeen[p.id] || lastIso > lastSeen[p.id]);
              const delta = recentDeltaPct(p);
              const mismatch = isNonCardiacMismatch(p);
              const nextTest = p.analysis?.nextTest;

              const cardTone =
                tier === "high"
                  ? "border-[#e5b3ae] bg-[#fffbf9]"
                  : tier === "elevated"
                  ? "border-[#e5ce98] bg-[#fffbf9]"
                  : "border-[#e8d6cf] bg-[#fffbf9]";
              const pctTone =
                tier === "high" ? "text-[#b42318]" : tier === "elevated" ? "text-[#9a5b00]" : "text-[#241a17]";
              const pillTone =
                tier === "high"
                  ? "border border-[#f1cac4] bg-[#fef3f2] text-[#b42318]"
                  : tier === "elevated"
                  ? "border border-[#eedcb4] bg-[#fef9ec] text-[#9a5b00]"
                  : "border border-[#cfe2d6] bg-[#f2f8f4] text-[#275e3e]";

              return (
                <li
                  key={p.id}
                  className={`flex min-w-0 items-center gap-2 rounded-xl border px-3 py-2.5 transition hover:border-[#cbb0a6] @[480px]:gap-3 @[480px]:px-3.5 ${cardTone}`}
                >
                  <button
                    type="button"
                    onClick={() => onSelect?.(p.id)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left @[480px]:gap-3"
                  >
                    <span className="w-4 shrink-0 text-center font-mono text-xs text-[#9b847c] @[480px]:w-5">
                      {idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 items-center gap-1.5 @[480px]:gap-2">
                        <span className="shrink-0 rounded bg-[#f4e4de] px-1.5 py-0.5 font-mono text-xs font-semibold text-[#4a322a]">
                          {p.bed}
                        </span>
                        <span className="min-w-0 truncate text-sm font-medium text-[#241a17]">
                          {patientTitle(p)}
                        </span>
                        {isNew && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#8e4a36]" title="Updated" />}
                      </div>
                      {(mismatch || p.reports.length > 0 || nextTest) && (
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#6b5852]">
                          {mismatch && (
                            <span className="rounded bg-[#f5e5df] px-1.5 py-0.5 text-[11px] font-medium text-[#5c433a]">
                              Non-cardiac admission
                            </span>
                          )}
                          {p.reports.length > 0 && (
                            <span className="rounded bg-[#edf6f0] px-1.5 py-0.5 text-[11px] font-medium text-[#275e3e]">
                              Patient report
                            </span>
                          )}
                          {nextTest && <span className="truncate">Next: {nextTest.test}</span>}
                        </div>
                      )}
                    </div>

                    <div className="flex shrink-0 flex-col items-end leading-tight">
                      <span className={`font-mono text-lg font-semibold @[480px]:text-xl ${pctTone}`}>
                        {formatPct(p.model?.probability)}
                      </span>
                      {Math.abs(delta) >= 0.5 && (
                        <span className={`font-mono text-[11px] font-medium ${delta > 0 ? "text-[#b42318]" : "text-[#275e3e]"}`}>
                          {delta > 0 ? `↑${delta}` : `↓${Math.abs(delta)}`}
                        </span>
                      )}
                    </div>

                    {tier && (
                      <span className={`hidden shrink-0 rounded-md px-2 py-0.5 text-[11px] font-medium @[520px]:inline-flex ${pillTone}`}>
                        {TIER_LABEL[tier]}
                      </span>
                    )}
                  </button>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {alerts.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onAckAlert?.(alerts[alerts.length - 1].id)}
                        className="h-8 rounded-lg border border-[#e5b3ae] bg-[#fef3f2] px-2.5 text-xs font-semibold text-[#b42318] transition hover:bg-[#fde6e4] @[480px]:h-9 @[480px]:px-3"
                      >
                        Ack
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onSelect?.(p.id)}
                      className="h-8 rounded-lg border border-[#dfcac2] bg-[#fffbf9] px-2.5 text-xs font-medium text-[#3c241c] transition hover:border-[#cbb0a6] hover:bg-[#f5e5df] @[480px]:h-9 @[480px]:px-3"
                    >
                      Open
                    </button>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </div>
  );
}
