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
      <header className="flex flex-wrap items-center justify-between gap-2.5 border-b border-stone-200 bg-white px-4 py-3 @[520px]:px-6 @[520px]:py-3.5">
        <h1 className="text-lg font-semibold text-stone-900">See next</h1>
        <div
          className="inline-flex shrink-0 rounded-lg border border-stone-200 bg-stone-100 p-0.5"
          role="group"
          aria-label="Filter queue"
        >
          <button
            type="button"
            onClick={() => setFilter("all")}
            className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition @[480px]:px-3 ${
              filter === "all" ? "bg-white text-stone-900 shadow-xs" : "text-stone-600 hover:text-stone-900"
            }`}
          >
            All ({sorted.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter("urgent")}
            className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition @[480px]:px-3 ${
              filter === "urgent" ? "bg-white text-stone-900 shadow-xs" : "text-stone-600 hover:text-stone-900"
            }`}
          >
            Needs attention ({urgentCount})
          </button>
        </div>
      </header>

      {pinned.length > 0 && (
        <div className="flex flex-col gap-2 px-4 pt-3 @[520px]:px-6" role="region" aria-label="Unacknowledged alerts">
          {pinned.map((p) => {
            const al = unackedAlerts(p);
            const latest = al[al.length - 1];
            const red = al.some((a) => a.reason === "red_flag");
            return (
              <div
                key={p.id}
                className={`flex flex-wrap items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm ${
                  red
                    ? "border-[#c83322] bg-[#c83322] text-white"
                    : "border-[#efb8b0] bg-[#fff1ef] text-[#a22417]"
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelect?.(p.id)}
                  className="min-w-0 flex-1 text-left text-sm"
                >
                  <b>Bed {p.bed}</b> — {latest.message}
                </button>
                <button
                  type="button"
                  onClick={() => onAckAlert?.(latest.id)}
                  className="h-8 shrink-0 rounded-lg border border-stone-300 bg-white px-3 text-xs font-semibold text-stone-900 hover:bg-stone-50"
                >
                  Acknowledge
                </button>
              </div>
            );
          })}
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3.5 @[520px]:px-6 @[520px]:py-4">
        {visible.length === 0 ? (
          <div className="rounded-xl border border-dashed border-stone-300 bg-white px-6 py-10 text-center text-sm text-stone-500">
            {filter === "urgent" ? "No patients currently require urgent attention." : "No patients admitted yet."}
          </div>
        ) : (
          <ol className="flex min-w-0 flex-col gap-2.5">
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
                  ? "border-[#efb8b0] bg-[#fff1ef]"
                  : tier === "elevated"
                  ? "border-[#edd095] bg-[#fef7e8]"
                  : "border-stone-200 bg-white";
              const stripe =
                tier === "high" ? "bg-[#c83322]" : tier === "elevated" ? "bg-[#b86e00]" : "bg-[#4f8c66]";
              const pctTone =
                tier === "high" ? "text-[#a22417]" : tier === "elevated" ? "text-[#864f00]" : "text-stone-900";
              const pillTone =
                tier === "high"
                  ? "bg-[#c83322] text-white"
                  : tier === "elevated"
                  ? "bg-[#b86e00] text-white"
                  : "bg-[#eef5f0] text-[#245c39]";

              return (
                <li
                  key={p.id}
                  className={`relative flex min-w-0 items-center gap-2 overflow-hidden rounded-xl border py-2.5 pl-3.5 pr-3 transition hover:border-stone-400 hover:shadow-xs @[480px]:gap-3 @[480px]:pl-4 @[480px]:pr-3.5 ${cardTone}`}
                >
                  <span className={`absolute bottom-0 left-0 top-0 w-1.5 ${stripe}`} />

                  <button
                    type="button"
                    onClick={() => onSelect?.(p.id)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left @[480px]:gap-3"
                  >
                    <span className="w-4 shrink-0 text-center font-mono text-xs text-stone-500 @[480px]:w-5">
                      {idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 items-center gap-1.5 @[480px]:gap-2">
                        <span className="shrink-0 rounded bg-stone-900 px-1.5 py-0.5 font-mono text-xs font-semibold text-white @[480px]:px-2">
                          {p.bed}
                        </span>
                        <span className="min-w-0 truncate text-sm font-semibold text-stone-900">
                          {patientTitle(p)}
                        </span>
                        {isNew && <span className="h-2 w-2 shrink-0 rounded-full bg-blue-600" title="Updated" />}
                      </div>
                      {(mismatch || p.reports.length > 0 || nextTest) && (
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          {mismatch && (
                            <span className="rounded-full border border-[#efb8b0] bg-[#fff1ef] px-2 py-0.5 text-[11px] font-semibold text-[#a22417]">
                              Non-cardiac
                            </span>
                          )}
                          {p.reports.length > 0 && (
                            <span className="rounded bg-[#eef5f0] px-1.5 py-0.5 text-[11px] font-semibold text-[#245c39]">
                              Report
                            </span>
                          )}
                          {nextTest && (
                            <span className="truncate text-xs text-stone-600">Next test: {nextTest.test}</span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex shrink-0 flex-col items-end leading-tight">
                      <span className={`font-mono text-lg font-bold @[480px]:text-xl ${pctTone}`}>
                        {formatPct(p.model?.probability)}
                      </span>
                      {Math.abs(delta) >= 0.5 && (
                        <span className={`font-mono text-[11px] font-semibold ${delta > 0 ? "text-[#a22417]" : "text-blue-700"}`}>
                          {delta > 0 ? `↑${delta}` : `↓${Math.abs(delta)}`}
                        </span>
                      )}
                    </div>

                    {tier && (
                      <span className={`hidden shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold @[520px]:inline-flex ${pillTone}`}>
                        {TIER_LABEL[tier]}
                      </span>
                    )}
                  </button>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {alerts.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onAckAlert?.(alerts[alerts.length - 1].id)}
                        className="h-8 rounded-lg bg-[#c83322] px-2.5 text-xs font-semibold text-white hover:bg-[#a82819] @[480px]:h-9 @[480px]:px-3"
                      >
                        Ack
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onSelect?.(p.id)}
                      className="h-8 rounded-lg border border-stone-300 bg-white px-2.5 text-xs font-semibold text-stone-800 hover:bg-stone-50 @[480px]:h-9 @[480px]:px-3"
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
