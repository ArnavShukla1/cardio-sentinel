"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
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

const ORDER_KEY = "cardio-sentinel:queue-order";
const ORDER_EVENT = "cardio-sentinel:queue-order-changed";

// The saved order lives in localStorage (this browser only); read it as an external store so the server render
// and the first client render agree.
const orderStore = {
  subscribe(cb: () => void) {
    window.addEventListener("storage", cb);
    window.addEventListener(ORDER_EVENT, cb);
    return () => {
      window.removeEventListener("storage", cb);
      window.removeEventListener(ORDER_EVENT, cb);
    };
  },
  get: () => localStorage.getItem(ORDER_KEY),
  getServer: () => null,
  set(ids: string[] | null) {
    if (ids) localStorage.setItem(ORDER_KEY, JSON.stringify(ids));
    else localStorage.removeItem(ORDER_KEY);
    window.dispatchEvent(new Event(ORDER_EVENT));
  },
};

function parseOrder(raw: string | null): string[] | null {
  try {
    const v = JSON.parse(raw ?? "null");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : null;
  } catch {
    return null;
  }
}

/**
 * The clinician's own order, if they moved anyone: their list first, and any patient not in it (newly admitted)
 * slotted in by urgency, just before the first patient they outrank.
 */
function applyManualOrder(auto: Patient[], manual: string[], score: (p: Patient) => number): Patient[] {
  const byId = new Map(auto.map((p) => [p.id, p]));
  const out = manual.filter((id) => byId.has(id)).map((id) => byId.get(id)!);
  for (const p of auto) {
    if (manual.includes(p.id)) continue;
    const at = out.findIndex((q) => score(q) < score(p));
    out.splice(at === -1 ? out.length : at, 0, p);
  }
  return out;
}

/** Default Right Pane: the prioritized Queue sorted by alerts, MI risk, and recent rise. */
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
  const rawOrder = useSyncExternalStore(orderStore.subscribe, orderStore.get, orderStore.getServer);
  const manual = useMemo(() => parseOrder(rawOrder), [rawOrder]);
  const saveOrder = orderStore.set;

  const urgencyScore = (p: Patient) => {
    const al = unackedAlerts(p);
    const hasRed = al.some((a) => a.reason === "red_flag") ? 1000 : 0;
    const hasAlert = al.length > 0 ? 500 : 0;
    const prob = (p.model?.probability ?? -0.01) * 100;
    const rise = Math.max(0, recentDeltaPct(p)) * 1.5;
    return hasRed + hasAlert + prob + rise;
  };

  const auto = [...patients].sort((a, b) => urgencyScore(b) - urgencyScore(a));
  const sorted = manual ? applyManualOrder(auto, manual, urgencyScore) : auto;
  const needsAttention = (p: Patient) => {
    const level = riskLevel(p.model?.probability);
    return level === "high" || level === "elevated" || unackedAlerts(p).length > 0;
  };
  const urgentCount = sorted.filter(needsAttention).length;
  const visible = filter === "urgent" ? sorted.filter(needsAttention) : sorted;
  const pinned = sorted.filter((p) => unackedAlerts(p).length > 0);
  // Swap with the neighbour the clinician can see (the filter may hide patients in between)
  const move = (id: string, dir: -1 | 1) => {
    const i = visible.findIndex((p) => p.id === id);
    const other = visible[i + dir];
    if (!other) return;
    const ids = sorted.map((p) => p.id);
    const a = ids.indexOf(id);
    const b = ids.indexOf(other.id);
    [ids[a], ids[b]] = [ids[b], ids[a]];
    saveOrder(ids);
  };
  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e8d6cf] bg-[#fffbf9] px-6 py-3.5">
        <div className="flex items-baseline gap-2.5">
          <h1 className="text-lg font-semibold text-[#241a17]">Queue</h1>
          {manual && (
            <span className="text-[11px] text-[#6b5852]">
              Your order ·{" "}
              <button type="button" onClick={() => saveOrder(null)} className="font-medium text-[#8e4a36] hover:underline">
                Reset to auto
              </button>
            </span>
          )}
        </div>
        <div className="inline-flex rounded-lg border border-[#e8d6cf] bg-[#f5e5df] p-0.5" role="group" aria-label="Filter queue">
          <button
            type="button"
            onClick={() => setFilter("all")}
            className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition @[480px]:px-3 ${
              filter === "all" ? "bg-[#fbdad0] text-[#3e1d13]" : "text-[#6b5852] hover:text-[#241a17]"
            }`}
          >
            All ({sorted.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter("urgent")}
            className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition @[480px]:px-3 ${
              filter === "urgent" ? "bg-[#fbdad0] text-[#3e1d13]" : "text-[#6b5852] hover:text-[#241a17]"
            }`}
          >
            Needs attention ({urgentCount})
          </button>
        </div>
      </header>

      {pinned.length > 0 && (
        <div className="flex flex-col gap-2 px-6 pt-3" role="region" aria-label="Alerts not seen yet">
          {pinned.map((p) => {
            const al = unackedAlerts(p);
            const latest = al[al.length - 1];
            const red = al.some((a) => a.reason === "red_flag");
            return (
              <div
                key={p.id}
                className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm ${
                  red
                    ? "border-[#c83322] bg-[#b42318] text-[#fffbf9]"
                    : "border-[#e6c4be] bg-white text-[#b42318]"
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelect?.(p.id)}
                  className="flex-1 text-left text-sm"
                >
                  <b>Bed {p.bed}</b> — {latest.message}
                </button>
                <button
                  type="button"
                  onClick={() => onAckAlert?.(latest.id)}
                  className="h-8 shrink-0 rounded-lg border border-[#dfcac2] bg-[#fffbf9] px-3 text-[11px] font-semibold text-[#241a17] hover:bg-[#f5e5df]"
                >
                  Seen
                </button>
              </div>
            );
          })}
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
                  : "border border-[#cfe2d6] bg-[#edf6f0] text-[#275e3e]";

              return (
                <li
                  key={p.id}
                  className={`flex min-w-0 items-center gap-2 rounded-xl border px-3 py-2.5 transition hover:border-[#cbb0a6] @[480px]:gap-3 @[480px]:px-3.5 ${cardTone}`}
                >

                  <div className="flex shrink-0 flex-col items-center">
                    <button
                      type="button"
                      onClick={() => move(p.id, -1)}
                      disabled={idx === 0}
                      aria-label={`Move bed ${p.bed} up`}
                      title="Move up"
                      className="h-5 w-6 rounded text-[10px] leading-none text-[#6b5852] hover:bg-[#3c241c]/10 hover:text-[#241a17] disabled:opacity-25"
                    >
                      ▲
                    </button>
                    <span className="font-mono text-[11px] text-[#6b5852]">{idx + 1}</span>
                    <button
                      type="button"
                      onClick={() => move(p.id, 1)}
                      disabled={idx === visible.length - 1}
                      aria-label={`Move bed ${p.bed} down`}
                      title="Move down"
                      className="h-5 w-6 rounded text-[10px] leading-none text-[#6b5852] hover:bg-[#3c241c]/10 hover:text-[#241a17] disabled:opacity-25"
                    >
                      ▼
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelect?.(p.id)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left @[480px]:gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 items-center gap-1.5 @[480px]:gap-2">
                        <span className="shrink-0 rounded bg-[#f4e4de] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#4a322a]">
                          {p.bed}
                        </span>
                        <span className="min-w-0 truncate text-sm font-medium text-[#241a17]">
                          {patientTitle(p)}
                        </span>
                        {isNew && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#8e4a36]" title="Updated" />}
                      </div>
                      {(mismatch || p.reports.length > 0 || nextTest) && (
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[#6b5852]">
                          {mismatch && (
                            <span className="rounded bg-[#f5e5df] px-1.5 py-0.5 font-mono font-medium text-[#5c433a]">
                              Non-cardiac admission
                            </span>
                          )}
                          {p.reports.length > 0 && (
                            <span className="rounded bg-[#edf6f0] px-1.5 py-0.5 font-mono font-medium text-[#275e3e]">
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
                        <span className={`font-mono font-mono font-medium ${delta > 0 ? "text-[#b42318]" : "text-[#275e3e]"}`}>
                          {delta > 0 ? `↑${delta}` : `↓${Math.abs(delta)}`}
                        </span>
                      )}
                    </div>

                    {tier && (
                      <span className={`hidden shrink-0 rounded-md px-2 py-0.5 font-mono font-medium @[520px]:inline-flex ${pillTone}`}>
                        {TIER_LABEL[tier]}
                      </span>
                    )}
                  </button>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {alerts.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onAckAlert?.(alerts[alerts.length - 1].id)}
                        className="h-8 rounded-lg border border-[#e5b3ae] bg-[#fef3f2] px-2.5 text-[11px] font-semibold text-[#b42318] transition hover:bg-[#fde6e4] @[480px]:h-9 @[480px]:px-3"
                      >
                        Seen
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onSelect?.(p.id)}
                      className="h-8 rounded-lg border border-[#dfcac2] bg-[#fffbf9] px-2.5 text-[11px] font-medium text-[#3c241c] transition hover:border-[#cbb0a6] hover:bg-[#f5e5df] @[480px]:h-9 @[480px]:px-3"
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
