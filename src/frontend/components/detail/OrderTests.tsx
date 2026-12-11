"use client";

import { useState } from "react";
import type { Patient, TestOrder } from "@/shared/types";
import { ORDERABLE_TESTS, suggestedOrder, type OrderableTest } from "@/shared/tests";
import { formatClock, formatPct, orderTestApi, updateOrderApi } from "@/frontend/lib/api";

const STATUS: Record<TestOrder["status"], { label: string; tone: string }> = {
  ordered: { label: "Waiting for nurse", tone: "bg-[#fef7e8] text-[#864f00] border-[#edd095]" },
  done: { label: "Collected", tone: "bg-[#eef5f0] text-[#245c39] border-[#b9d6c3]" },
  cancelled: { label: "Cancelled", tone: "bg-stone-100 text-stone-500 border-stone-200" },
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
    <section className="rounded-xl border border-stone-200 bg-white p-4">
      <h2 className="mb-3 text-sm font-semibold text-stone-900">Order a test</h2>

      {suggestion && suggested && (
        <button
          type="button"
          onClick={() => setTest(suggested)}
          className="mb-3 w-full rounded-lg border border-[#c9d8ec] bg-[#f1f6fc] px-3 py-2 text-left text-xs text-[#1d4f8a] hover:bg-[#e8f0fa]"
        >
          <b>Model suggests: {suggested}.</b> If high, risk goes to{" "}
          <b className="font-mono">{formatPct(suggestion.ifHigh)}</b>; if normal, to{" "}
          <b className="font-mono">{formatPct(suggestion.ifNormal)}</b>.
        </button>
      )}

      <form onSubmit={order} className="space-y-2.5">
        <div className="grid gap-2.5 sm:grid-cols-[1fr_auto]">
          <select
            aria-label="Test"
            value={test}
            onChange={(e) => setTest(e.target.value as OrderableTest)}
            className="h-10 rounded-lg border border-stone-300 bg-white px-3 text-sm font-medium text-stone-900 focus:border-blue-600 focus:outline-none"
          >
            {ORDERABLE_TESTS.map((t) => (
              <option key={t.name} value={t.name}>
                {t.name}
                {t.name === suggested ? " (suggested)" : ""}
              </option>
            ))}
          </select>
          <div className="inline-flex h-10 rounded-lg border border-stone-300 bg-stone-100 p-0.5" role="group" aria-label="Priority">
            {(["routine", "stat"] as const).map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={priority === v}
                onClick={() => setPriority(v)}
                className={`rounded-md px-3.5 text-xs font-semibold ${
                  priority === v ? (v === "stat" ? "bg-[#c83322] text-white" : "bg-white text-stone-900 shadow-xs") : "text-stone-600"
                }`}
              >
                {v === "stat" ? "STAT" : "Routine"}
              </button>
            ))}
          </div>
        </div>
        <div className="grid gap-2.5 sm:grid-cols-[1fr_160px_auto]">
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={300}
            placeholder="Note for the nurse (optional), e.g. 3 h after the first troponin"
            className="h-10 rounded-lg border border-stone-300 bg-white px-3 text-sm text-stone-900 focus:border-blue-600 focus:outline-none"
          />
          <input
            aria-label="Ordered by"
            value={orderedBy}
            onChange={(e) => setOrderedBy(e.target.value)}
            maxLength={60}
            className="h-10 rounded-lg border border-stone-300 bg-white px-3 text-sm text-stone-900 focus:border-blue-600 focus:outline-none"
          />
          <button
            type="submit"
            disabled={busy || !orderedBy.trim()}
            className="h-10 rounded-lg bg-stone-900 px-4 text-sm font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
          >
            {busy ? "Ordering…" : "Order test"}
          </button>
        </div>
      </form>

      {justOrdered && <p className="mt-2 text-xs font-medium text-[#245c39]">{justOrdered}</p>}
      {error && <p className="mt-2 text-xs font-medium text-red-700">{error}</p>}

      {orders.length > 0 && (
        <ul className="mt-4 divide-y divide-stone-100 border-t border-stone-100">
          {orders.map((o) => (
            <li key={o.id} className="flex flex-wrap items-center gap-2.5 py-2.5 text-sm">
              {o.priority === "stat" && (
                <span className="rounded bg-[#c83322] px-1.5 py-0.5 text-[10px] font-bold text-white">STAT</span>
              )}
              <span className="min-w-0 flex-1">
                <b className="text-stone-900">{o.test}</b>
                <span className="text-xs text-stone-500">
                  {" "}
                  · {o.orderedBy} · {formatClock(o.orderedAt)}
                  {o.note && ` · "${o.note}"`}
                </span>
              </span>
              <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS[o.status].tone}`}>
                {STATUS[o.status].label}
                {o.status !== "ordered" && ` ${formatClock(o.updatedAt)}`}
              </span>
              {o.status === "ordered" && (
                <span className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => void update(o, "done")}
                    className="h-8 rounded-lg border border-stone-300 bg-white px-2.5 text-xs font-semibold text-stone-800 hover:bg-stone-50"
                  >
                    Mark collected
                  </button>
                  <button
                    type="button"
                    onClick={() => void update(o, "cancelled")}
                    className="h-8 rounded-lg px-2 text-xs font-medium text-stone-500 hover:bg-stone-100"
                  >
                    Cancel
                  </button>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
