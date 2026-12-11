"use client";

import { useState } from "react";
import type { Patient, TestOrder } from "@/shared/types";
import { ORDERABLE_TESTS, suggestedOrder, type OrderableTest } from "@/shared/tests";
import { formatClock, formatPct, orderTestApi, updateOrderApi } from "@/frontend/lib/api";

const STATUS: Record<TestOrder["status"], { label: string; tone: string }> = {
  ordered: { label: "With nurse", tone: "bg-white text-[#9a5b00] border-[#e5ce98]" },
  done: { label: "Collected", tone: "bg-[#edf6f0] text-[#2d6344] border-[#b9d6c3]" },
  cancelled: { label: "Cancelled", tone: "bg-[#efebe3] text-[#6b5852] border-[#e3ddd3]" },
};

/** Order a test for the nurse from the patient's page. The model's "which test next" suggestion is preselected. */
export function OrderTests({ patient: p }: { patient: Patient }) {
  const suggestion = p.analysis?.nextTest ?? null;
  const suggested = suggestedOrder(suggestion?.test);
  const [test, setTest] = useState<OrderableTest>(suggested ?? ORDERABLE_TESTS[0].name);
  const [priority, setPriority] = useState<"stat" | "routine">("routine");
  const [note, setNote] = useState("");
  const [orderedBy, setOrderedBy] = useState("Dr. on call");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [justOrdered, setJustOrdered] = useState<string | null>(null);
  const [showNote, setShowNote] = useState(false);

  const orders = [...(p.orders ?? [])].reverse();

  async function order(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const o = await orderTestApi(p.id, { test, priority, note: note.trim() || undefined, orderedBy });
      setJustOrdered(`${o.test} ordered. The nurse has been notified.`);
      setNote("");
      setPriority("routine");
      setShowNote(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not order the test");
    } finally {
      setBusy(false);
    }
  }

  async function update(o: TestOrder, status: "done" | "cancelled") {
    setError(null);
    try {
      await updateOrderApi(p.id, o.id, status);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update the order");
    }
  }

  return (
    <section className="rounded-xl border border-[#e3ddd3] bg-[#fffefb] p-3.5">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold text-[#241a17]">Order a test</h2>
        {suggestion && suggested && (
          <span className="truncate font-mono text-[#6b5852]" title={`If high: ${formatPct(suggestion.ifHigh)} · if normal: ${formatPct(suggestion.ifNormal)}`}>
            Suggested: <b className="text-[#1d4f8a]">{suggested}</b>
          </span>
        )}
      </div>

      <form onSubmit={order} className="space-y-2">
        <div className="flex gap-1.5">
          <select
            aria-label="Test"
            value={test}
            onChange={(e) => setTest(e.target.value as OrderableTest)}
            className="h-9 min-w-0 flex-1 rounded-lg border border-[#d8d1c5] bg-[#fffefb] px-2 text-sm text-[#241a17] focus:border-[#3c241c] focus:outline-none"
          >
            {ORDERABLE_TESTS.map((t) => (
              <option key={t.name} value={t.name}>
                {t.name}
                {t.name === suggested ? " (suggested)" : ""}
              </option>
            ))}
          </select>
          <button
            type="button"
            aria-pressed={priority === "stat"}
            onClick={() => setPriority((v) => (v === "stat" ? "routine" : "stat"))}
            title="Toggle STAT"
            className={`h-9 shrink-0 rounded-lg px-2.5 text-[11px] font-bold ${
              priority === "stat" ? "bg-[#3c241c] text-[#fffefb]" : "border border-[#d8d1c5] bg-[#fffefb] text-[#6b5852] hover:bg-[#efebe3]"
            }`}
          >
            STAT
          </button>
          <button
            type="submit"
            disabled={busy || !orderedBy.trim()}
            className="h-9 shrink-0 rounded-lg bg-[#3c241c] px-3 text-[11px] font-semibold text-[#fffefb] hover:bg-[#2a1812] disabled:opacity-50"
          >
            {busy ? "Ordering…" : "Order"}
          </button>
        </div>
        {showNote ? (
          <div className="flex gap-1.5">
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={300}
              placeholder="Note for the nurse"
              className="h-8 min-w-0 flex-1 rounded-lg border border-[#d8d1c5] bg-[#fffefb] px-2.5 text-[11px] text-[#241a17] focus:border-[#3c241c] focus:outline-none"
            />
            <input
              aria-label="Ordered by"
              value={orderedBy}
              onChange={(e) => setOrderedBy(e.target.value)}
              maxLength={60}
              className="h-8 w-28 rounded-lg border border-[#d8d1c5] bg-[#fffefb] px-2.5 text-[11px] text-[#241a17] focus:border-[#3c241c] focus:outline-none"
            />
          </div>
        ) : (
          <button type="button" onClick={() => setShowNote(true)} className="text-[11px] font-medium text-[#3c241c] hover:underline">
            + note for the nurse
          </button>
        )}
      </form>

      {justOrdered && <p className="mt-1.5 text-[11px] font-medium text-[#2d6344]">{justOrdered}</p>}
      {error && <p className="mt-2 text-[11px] font-medium text-[#9a5b00]">{error}</p>}

      {orders.length > 0 && (
        <ul className="mt-2.5 divide-y divide-[#f0e2dc] border-t border-[#f0e2dc]">
          {orders.map((o) => (
            <li key={o.id} className="flex items-center gap-2 py-1.5 text-[11px]">
              {o.priority === "stat" && (
                <span className="rounded bg-[#3c241c] px-1.5 py-0.5 text-[10px] font-bold text-[#fffefb]">STAT</span>
              )}
              <span className="min-w-0 flex-1">
                <b className="text-[#241a17]">{o.test}</b>
                <span className="text-[#6b5852]"> · {formatClock(o.orderedAt)}</span>
              </span>
              <span
                title={`${o.orderedBy}${o.note ? ` · "${o.note}"` : ""}`}
                className={`shrink-0 rounded-full border px-2 py-0.5 font-mono font-semibold ${STATUS[o.status].tone}`}
              >
                {STATUS[o.status].label}
              </span>
              {o.status === "ordered" && (
                <button
                  type="button"
                  onClick={() => void update(o, "cancelled")}
                  aria-label={`Cancel ${o.test}`}
                  title="Cancel order"
                  className="shrink-0 rounded px-1.5 text-[#9b847c] hover:bg-[#efebe3] hover:text-[#4a322a]"
                >
                  ✕
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
