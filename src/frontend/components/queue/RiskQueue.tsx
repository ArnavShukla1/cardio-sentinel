"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import type { Patient } from "@/shared/types";
import { riskLevel } from "@/shared/risk";
import { BedTile } from "@/frontend/components/board/UnitBoard";
import {
  latestActivityIso,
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
}: {
  patients?: Patient[];
  lastSeen?: Record<string, string>;
  onSelect?: (id: string) => void;
}) {
  const [filter, setFilter] = useState<"all" | "urgent">("all");
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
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
  // Drag and drop: the dragged patient takes the target's place (the target shifts down or up)
  const dropOn = (targetId: string) => {
    if (!dragId || dragId === targetId) return;
    const ids = sorted.map((p) => p.id).filter((id) => id !== dragId);
    const down = sorted.findIndex((p) => p.id === dragId) < sorted.findIndex((p) => p.id === targetId);
    ids.splice(ids.indexOf(targetId) + (down ? 1 : 0), 0, dragId);
    saveOrder(ids);
  };
  return (
    <div className="flex h-full min-h-0 flex-col">

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3.5 @[520px]:px-6 @[520px]:py-4">
        <div className="mx-auto mb-3 flex max-w-3xl flex-wrap items-center justify-between gap-2 pl-8">
          <div className="flex items-baseline gap-2.5 text-[11px] text-[#6b5852]">
            <h2 className="text-sm font-semibold text-[#241a17]">Queue</h2>
            {manual && (
              <>
                Your order ·{" "}
                <button type="button" onClick={() => saveOrder(null)} className="font-medium text-[#8e4a36] hover:underline">
                  Reset to auto
                </button>
              </>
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
        </div>
        {visible.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#dfc8bf] bg-[#fffbf9] px-6 py-10 text-center text-sm text-[#6b5852]">
            {filter === "urgent" ? "No patients currently require urgent attention." : "No patients admitted yet."}
          </div>
        ) : (
          <ol className="mx-auto flex min-w-0 max-w-3xl flex-col gap-2.5">
            {visible.map((p, idx) => {
              const lastIso = latestActivityIso(p);
              const isNew = !!lastIso && (!lastSeen[p.id] || lastIso > lastSeen[p.id]);
              return (
                <li
                  key={p.id}
                  draggable
                  onDragStart={(e) => {
                    setDragId(p.id);
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  onDragOver={(e) => {
                    if (!dragId) return;
                    e.preventDefault();
                    setOverId(p.id);
                  }}
                  onDragLeave={() => setOverId((o) => (o === p.id ? null : o))}
                  onDrop={(e) => {
                    e.preventDefault();
                    dropOn(p.id);
                  }}
                  onDragEnd={() => {
                    setDragId(null);
                    setOverId(null);
                  }}
                  className={`flex min-w-0 cursor-grab items-center gap-2 rounded-lg transition active:cursor-grabbing ${
                    dragId === p.id ? "opacity-40" : ""
                  } ${overId === p.id && dragId !== p.id ? "ring-2 ring-[#8e4a36] ring-offset-2 ring-offset-[#fdf5f1]" : ""}`}
                >
                  <div className="flex shrink-0 flex-col items-center text-[#6b5852]">
                    <button
                      type="button"
                      onClick={() => move(p.id, -1)}
                      disabled={idx === 0}
                      aria-label={`Move bed ${p.bed} up`}
                      title="Move up"
                      className="h-5 w-6 rounded text-[10px] leading-none hover:bg-[#3c241c]/10 hover:text-[#241a17] disabled:opacity-25"
                    >
                      ▲
                    </button>
                    <span className="font-mono text-[11px]">{idx + 1}</span>
                    <button
                      type="button"
                      onClick={() => move(p.id, 1)}
                      disabled={idx === visible.length - 1}
                      aria-label={`Move bed ${p.bed} down`}
                      title="Move down"
                      className="h-5 w-6 rounded text-[10px] leading-none hover:bg-[#3c241c]/10 hover:text-[#241a17] disabled:opacity-25"
                    >
                      ▼
                    </button>
                  </div>
                  <div className="min-w-0 flex-1 [&>button]:cursor-grab [&>button]:active:cursor-grabbing">
                    <BedTile patient={p} isNew={isNew} onSelect={onSelect} />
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
