"use client";

import Link from "next/link";
import type { NurseNote, Patient, TestOrder } from "@/shared/types";
import { formatClock, markNurseNoteSeenApi, openOrders, updateOrderApi, usePatients } from "@/frontend/lib/api";

/**
 * The nurse's view: tests the clinicians ordered and their notes, across the ward. The nurse marks a test
 * collected or a note seen; the clinician sees that status on the patient's page. Phone pushes link here.
 */
export function NurseStation() {
  const { patients, error } = usePatients();

  const tests = patients
    .flatMap((p) => openOrders(p).map((o) => ({ p, o })))
    .sort((a, b) => (a.o.priority === b.o.priority ? (a.o.orderedAt < b.o.orderedAt ? -1 : 1) : a.o.priority === "stat" ? -1 : 1));
  const notes = patients
    .flatMap((p) => (p.nurseNotes ?? []).filter((n) => !n.seenAt).map((n) => ({ p, n })))
    .sort((a, b) => (a.n.sentAt < b.n.sentAt ? -1 : 1));
  const done = patients
    .flatMap((p) => [
      ...(p.orders ?? []).filter((o) => o.status === "done").map((o) => ({ p, at: o.updatedAt, text: `${o.test} collected` })),
      ...(p.nurseNotes ?? []).filter((n) => n.seenAt).map((n) => ({ p, at: n.seenAt!, text: `Note seen: ${n.text}` })),
    ])
    .sort((a, b) => (a.at < b.at ? 1 : -1))
    .slice(0, 8);

  const collect = (p: Patient, o: TestOrder) =>
    void updateOrderApi(p.id, o.id, "done").catch((e) => console.warn("could not mark the test collected", e));
  const seen = (p: Patient, n: NurseNote) =>
    void markNurseNoteSeenApi(p.id, n.id).catch((e) => console.warn("could not mark the note seen", e));

  return (
    <div className="min-h-screen bg-[#f5f4f0]">
      <header className="flex items-center justify-between border-b border-stone-200 bg-white px-6 py-3.5">
        <div className="flex items-center gap-3">
          <span className="text-[15px] font-semibold text-stone-900">Cardio Sentinel</span>
          <span className="text-sm text-stone-500">Nurse station · Ward 4/5</span>
        </div>
        <div className="flex items-center gap-3">
          {error && <span className="text-xs font-medium text-red-700">{error}</span>}
          <Link href="/" className="text-sm font-medium text-stone-500 hover:text-stone-900">
            Clinician view →
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-5 px-6 py-6">
        <section>
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-stone-500">Tests to collect ({tests.length})</h2>
          {tests.length === 0 ? (
            <p className="rounded-xl border border-dashed border-stone-300 bg-white px-4 py-6 text-center text-sm text-stone-500">
              No tests waiting.
            </p>
          ) : (
            <ul className="divide-y divide-stone-100 overflow-hidden rounded-xl border border-stone-200 bg-white">
              {tests.map(({ p, o }) => (
                <li key={o.id} className="flex items-center gap-3 px-4 py-3">
                  {o.priority === "stat" && <span className="rounded bg-[#c83322] px-1.5 py-0.5 text-[11px] font-bold text-white">STAT</span>}
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] text-stone-900">
                      <b>Bed {p.bed}</b> · {o.test}
                    </p>
                    <p className="text-xs text-stone-500">
                      {o.orderedBy} · {formatClock(o.orderedAt)}
                      {o.note && ` · "${o.note}"`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => collect(p, o)}
                    className="h-10 shrink-0 rounded-lg bg-stone-900 px-4 text-sm font-semibold text-white hover:bg-stone-800"
                  >
                    Collected
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-stone-500">Notes from clinicians ({notes.length})</h2>
          {notes.length === 0 ? (
            <p className="rounded-xl border border-dashed border-stone-300 bg-white px-4 py-6 text-center text-sm text-stone-500">
              No new notes.
            </p>
          ) : (
            <ul className="divide-y divide-stone-100 overflow-hidden rounded-xl border border-stone-200 bg-white">
              {notes.map(({ p, n }) => (
                <li key={n.id} className="flex items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] text-stone-900">
                      <b>Bed {p.bed}</b> · {n.text}
                    </p>
                    <p className="text-xs text-stone-500">
                      {n.from} · {formatClock(n.sentAt)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => seen(p, n)}
                    className="h-10 shrink-0 rounded-lg border border-stone-300 bg-white px-4 text-sm font-semibold text-stone-900 hover:bg-stone-50"
                  >
                    Seen
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {done.length > 0 && (
          <section>
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-stone-500">Done recently</h2>
            <ul className="space-y-1 text-sm text-stone-500">
              {done.map((d, i) => (
                <li key={i}>
                  ✓ <b className="text-stone-700">Bed {d.p.bed}</b> · {d.text} · {formatClock(d.at)}
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
}
