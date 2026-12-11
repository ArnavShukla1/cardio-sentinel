"use client";

import { useId, useState } from "react";
import type { Patient, TestOrder } from "@/shared/types";
import { ORDERABLE_TESTS, suggestedOrder, type OrderableTest } from "@/shared/tests";
import { formatClock, formatPct, orderTestApi, updateOrderApi } from "@/frontend/lib/api";

const STATUS: Record<TestOrder["status"], { label: string; tone: string }> = {
  ordered: { label: "With nurse", tone: "bg-[#fdf6e7] text-[#8a4f00] border-[#e6cd93]" },
  done: { label: "Collected", tone: "bg-[#edf6f0] text-[#24593a] border-[#b9d6c3]" },
  cancelled: { label: "Cancelled", tone: "bg-[#f3efe8] text-[#5c4b45] border-[#e3ddd3]" },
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

  const testSelectId = useId();
  const noteInputId = useId();
  const orderedById = useId();

  const orders = [...(p.orders ?? [])].reverse();

  async function order(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setJustOrdered(null);
    try {
      const o = await orderTestApi(p.id, { test, priority, note: note.trim() || undefined, orderedBy });
      setJustOrdered(`${o.test} ordered${o.priority === "stat" ? " (STAT)" : ""}. The nurse has been notified.`);
      setNote("");
      setPriority("routine");
      setShowNote(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not order the test.");
    } finally {
      setBusy(false);
    }
  }

  async function update(o: TestOrder, status: "done" | "cancelled") {
    setError(null);
    try {
      await updateOrderApi(p.id, o.id, status);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update the order.");
    }
  }

  return (
    <section
      aria-labelledby="order-test-heading"
      className="rounded-2xl border border-[#e3ddd3] bg-[#fffefb] p-5 sm:p-6"
    >
      <div className="mb-4 flex items-baseline justify-between gap-2">
        <h2 id="order-test-heading" className="text-lg font-semibold tracking-tight text-[#241a17]">
          Order a test
        </h2>
        {orders.filter((o) => o.status === "ordered").length > 0 && (
          <span className="rounded-full border border-[#e6cd93] bg-[#fdf6e7] px-2.5 py-0.5 text-[13px] font-semibold text-[#8a4f00]">
            {orders.filter((o) => o.status === "ordered").length} pending
          </span>
        )}
      </div>

      {suggestion && suggested && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#cde0f5] bg-[#f4f8fd] px-4 py-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#163d6b]">
              Suggested next: {suggested}
            </p>
            <p className="mt-0.5 font-mono text-[13px] tabular-nums text-[#3f5f87]">
              If high {formatPct(suggestion.ifHigh)} · If normal {formatPct(suggestion.ifNormal)}
            </p>
          </div>
          {test !== suggested && (
            <button
              type="button"
              onClick={() => setTest(suggested)}
              className="min-h-[36px] shrink-0 rounded-lg border border-[#b5d0ee] bg-[#fffefb] px-3 text-[13px] font-semibold text-[#163d6b] transition hover:bg-[#e8f1fb] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#163d6b]"
            >
              Select
            </button>
          )}
        </div>
      )}

      <form onSubmit={order} aria-labelledby="order-test-heading" className="space-y-3.5">
        <div>
          <label htmlFor={testSelectId} className="mb-1.5 block text-sm font-medium text-[#5c4b45]">
            Test to collect
          </label>
          <select
            id={testSelectId}
            name="test"
            value={test}
            onChange={(e) => {
              setTest(e.target.value as OrderableTest);
              setJustOrdered(null);
            }}
            className="h-12 w-full rounded-xl border border-[#d8d1c5] bg-[#fffefb] px-3.5 text-base font-medium text-[#241a17] transition hover:border-[#b8a99e] focus-visible:border-[#3c241c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3c241c]/20"
          >
            {ORDERABLE_TESTS.map((t) => (
              <option key={t.name} value={t.name}>
                {t.name}
                {t.name === suggested ? " (suggested)" : ""}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            aria-pressed={priority === "stat"}
            onClick={() => setPriority((v) => (v === "stat" ? "routine" : "stat"))}
            className={`inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-xl px-4 text-[15px] font-semibold transition active:translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3c241c] focus-visible:ring-offset-2 ${
              priority === "stat"
                ? "bg-[#b42318] text-[#fffefb] hover:bg-[#991b12]"
                : "border border-[#d8d1c5] bg-[#fffefb] text-[#241a17] hover:bg-[#f3eee7]"
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${priority === "stat" ? "bg-[#fffefb]" : "bg-[#b8a99e]"}`}
              aria-hidden
            />
            STAT
          </button>

          <button
            type="submit"
            disabled={busy || !orderedBy.trim()}
            className="min-h-[48px] flex-1 rounded-xl bg-[#3c241c] px-5 text-[15px] font-semibold text-[#fffefb] transition hover:bg-[#2a1812] active:translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3c241c] focus-visible:ring-offset-2 disabled:opacity-50"
          >
            {busy ? "Ordering…" : priority === "stat" ? "Order STAT test" : "Order test"}
          </button>
        </div>

        {showNote ? (
          <div className="grid gap-3 rounded-xl border border-[#ebe5dc] bg-[#faf8f4] p-3.5 sm:grid-cols-[1fr_150px]">
            <div>
              <label htmlFor={noteInputId} className="mb-1 block text-[13px] font-medium text-[#5c4b45]">
                Note for nurse
              </label>
              <input
                id={noteInputId}
                name="note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={300}
                placeholder="e.g. Draw before next dose"
                className="h-11 w-full rounded-xl border border-[#d8d1c5] bg-[#fffefb] px-3 text-base text-[#241a17] placeholder:text-[#7c6a63] focus:border-[#3c241c] focus:outline-none focus:ring-2 focus:ring-[#3c241c]/15"
              />
            </div>
            <div>
              <label htmlFor={orderedById} className="mb-1 block text-[13px] font-medium text-[#5c4b45]">
                Ordered by
              </label>
              <input
                id={orderedById}
                name="orderedBy"
                value={orderedBy}
                onChange={(e) => setOrderedBy(e.target.value)}
                maxLength={60}
                className="h-11 w-full rounded-xl border border-[#d8d1c5] bg-[#fffefb] px-3 text-base text-[#241a17] focus:border-[#3c241c] focus:outline-none focus:ring-2 focus:ring-[#3c241c]/15"
              />
            </div>
          </div>
        ) : (
          <button
            type="button"
            aria-expanded={showNote}
            onClick={() => setShowNote(true)}
            className="inline-flex min-h-[36px] items-center rounded-lg px-1 text-sm font-medium text-[#5c4b45] transition hover:text-[#241a17] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3c241c]"
          >
            + Add instructions for the nurse
          </button>
        )}
      </form>

      {justOrdered && (
        <p role="status" className="mt-3.5 rounded-xl border border-[#b9d6c3] bg-[#edf6f0] px-3.5 py-2.5 text-sm font-medium text-[#24593a]">
          {justOrdered}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3.5 rounded-xl border border-[#ecd39b] bg-[#fdf6e7] px-3.5 py-2.5 text-sm font-medium text-[#8a4f00]">
          {error}
        </p>
      )}

      {orders.length > 0 && (
        <div className="mt-5 border-t border-[#ece6dc] pt-4">
          <h3 className="mb-2 text-sm font-semibold text-[#5c4b45]">Recent orders</h3>
          <ul className="divide-y divide-[#f0eae1]">
            {orders.map((o) => (
              <li key={o.id} className="flex items-center gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {o.priority === "stat" && (
                      <span className="rounded-md bg-[#b42318] px-2 py-0.5 text-xs font-bold text-[#fffefb]">
                        STAT
                      </span>
                    )}
                    <span className="text-[15px] font-semibold text-[#241a17]">{o.test}</span>
                  </div>
                  <p className="mt-0.5 text-[13px] text-[#5c4b45]">
                    {formatClock(o.orderedAt)} · {o.orderedBy}
                    {o.note ? ` · “${o.note}”` : ""}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full border px-2.5 py-1 text-[13px] font-semibold ${STATUS[o.status].tone}`}
                >
                  {STATUS[o.status].label}
                </span>
                {o.status === "ordered" && (
                  <button
                    type="button"
                    onClick={() => void update(o, "cancelled")}
                    aria-label={`Cancel ${o.test}`}
                    title="Cancel order"
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-[#6b5852] transition hover:bg-[#efebe3] hover:text-[#241a17] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3c241c]"
                  >
                    ✕
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
