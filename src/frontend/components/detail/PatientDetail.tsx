"use client";

import Link from "next/link";
import { useState } from "react";
import type { Citation, CitedText, Patient } from "@/shared/types";
import { riskLevel } from "@/shared/risk";
import { bodyRegionLabel } from "@/shared/bodyMap";
import {
  TIER_LABEL,
  acknowledgePatientAlerts,
  formatClock,
  formatPct,
  isNonCardiacMismatch,
  openOrders,
  patientTitle,
  recentDeltaPct,
  unackedAlerts,
  usePatient,
} from "@/frontend/lib/api";
import { RiskChart } from "./RiskChart";
import { CareTeamVoiceComposer } from "./CareTeamVoiceComposer";
import { OrderTests } from "./OrderTests";

type Tab = "patient" | "timeline";
const LANGUAGE_NAMES: Record<string, string> = { en: "English", fr: "French", hi: "Hindi", pa: "Punjabi" };
const languageName = (code: string) => LANGUAGE_NAMES[code] ?? code;

function CitedBullets({ items, empty, onCite }: { items: CitedText[] | undefined; empty: string; onCite: (c: Citation) => void }) {
  if (!items?.length) return <p className="text-xs text-stone-500">{empty}</p>;
  return (
    <ul className="list-disc space-y-1 pl-4 text-sm leading-snug text-stone-800">
      {items.map((item, i) => {
        const seen = new Set<string>();
        const cites = item.citations.filter((c) => !seen.has(c.sourceId) && seen.add(c.sourceId));
        return (
          <li key={i}>
            {item.text}
            {cites.map((c, j) => (
              <button
                key={c.sourceId}
                type="button"
                onClick={() => onCite(c)}
                title={c.source}
                className="ml-1 align-super text-[10px] font-semibold text-blue-700 hover:underline"
              >
                [{j + 1}]
              </button>
            ))}
          </li>
        );
      })}
    </ul>
  );
}

function DetailBody({
  patient: p,
  onBack,
  onAckAlert,
}: {
  patient: Patient;
  onBack?: () => void;
  onAckAlert: (alertId: string) => void;
}) {
  const [tab, setTab] = useState<Tab>("patient");
  const [cite, setCite] = useState<Citation | null>(null);
  const [notesOpen, setNotesOpen] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);

  const prob = p.model?.probability ?? null;
  const tier = riskLevel(prob);
  const delta = recentDeltaPct(p);
  const mismatch = isNonCardiacMismatch(p);
  const openAlerts = unackedAlerts(p);
  const drivers = p.model?.topDrivers ?? [];
  const maxAbsShap = Math.max(0.01, ...drivers.map((d) => Math.abs(d.shap)));
  const events = [...p.events].sort((a, b) => (a.availableAt < b.availableAt ? 1 : -1));
  const pendingTests = openOrders(p).length;
  // The conversation with the patient: their tablet reports and the care team's notes, newest first
  const conversation = [
    ...p.reports.map((r) => ({ kind: "from" as const, at: r.submittedAt, r })),
    ...(p.messages ?? []).map((m) => ({ kind: "to" as const, at: m.sentAt, m })),
    ...(p.nurseNotes ?? []).map((n) => ({ kind: "nurse" as const, at: n.sentAt, n })),
  ].sort((a, b) => (a.at < b.at ? 1 : -1));

  const topBorder =
    tier === "high" ? "border-t-[#c83322]" : tier === "elevated" ? "border-t-[#b86e00]" : "border-t-[#4f8c66]";
  const pctTone =
    tier === "high" ? "text-[#a22417]" : tier === "elevated" ? "text-[#864f00]" : "text-stone-900";
  const pillTone =
    tier === "high"
      ? "bg-[#c83322] text-white"
      : tier === "elevated"
      ? "bg-[#b86e00] text-white"
      : "bg-[#eef5f0] text-[#245c39]";

  return (
    <div className="relative flex h-full min-h-0 flex-col bg-[#f6f5f2]">
      {/* Calm Patient Header */}
      <header className={`flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 border-t-4 bg-white px-6 py-3.5 ${topBorder}`}>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            {onBack ? (
              <button
                type="button"
                onClick={onBack}
                className="rounded-md px-1.5 py-1 text-sm font-semibold text-stone-600 hover:bg-stone-100 hover:text-stone-900"
              >
                ← See next
              </button>
            ) : (
              <Link
                href="/"
                className="rounded-md px-1.5 py-1 text-sm font-semibold text-stone-600 hover:bg-stone-100 hover:text-stone-900"
              >
                ← Ward board
              </Link>
            )}
            <span className="h-4 w-px bg-stone-200" />
            <span className="rounded bg-stone-900 px-2 py-0.5 font-mono text-xs font-semibold text-white">
              Bed {p.bed}
            </span>
            <h1 className="text-lg font-semibold text-stone-900">{patientTitle(p)}</h1>
          </div>
          {mismatch && (
            <div className="mt-1.5">
              <span className="inline-flex items-center rounded-full border border-[#efb8b0] bg-[#fff1ef] px-2.5 py-0.5 text-xs font-semibold text-[#a22417]">
                Non-cardiac admission · High MI risk
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-3">
          <span className={`font-mono text-3xl font-semibold ${pctTone}`}>{formatPct(prob)}</span>
          <div className="flex flex-col items-end gap-0.5">
            {tier ? (
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${pillTone}`}>
                {TIER_LABEL[tier]}
              </span>
            ) : (
              <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-500">
                Unscored
              </span>
            )}
            {Math.abs(delta) >= 0.5 && (
              <span className={`font-mono text-xs ${delta > 0 ? "text-[#a22417]" : "text-blue-700"}`}>
                {delta > 0 ? `↑${delta}` : `↓${Math.abs(delta)}`} pts
              </span>
            )}
          </div>
        </div>
      </header>

      {/* Clean Underline Tabs */}
      <div className="flex items-center justify-between border-b border-stone-200 bg-white px-6">
        <div className="flex gap-5" role="tablist" aria-label="Patient sections">
          {(
            [
              ["patient", pendingTests ? `Patient · ${pendingTests} test${pendingTests > 1 ? "s" : ""} pending` : "Patient"],
              ["timeline", `Timeline (${p.events.length})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`relative py-3 text-sm transition ${
                tab === id
                  ? "font-semibold text-stone-900 after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-stone-900"
                  : "font-medium text-stone-500 hover:text-stone-900"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Scrollable Body */}
      <div className="flex-1 space-y-4 overflow-auto px-6 py-4">
        {openAlerts.length > 0 && (
          <div className="flex items-center gap-3 rounded-xl border border-[#efb8b0] bg-[#fff1ef] px-4 py-3 text-sm text-[#a22417]">
            <div className="flex-1 space-y-1">
              {openAlerts.map((a) => (
                <div key={a.id}>
                  <b>
                    {a.reason === "red_flag" ? "Red flag" : "Threshold alert"} ({formatClock(a.sentAt)}):
                  </b>{" "}
                  {a.message}
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => onAckAlert(openAlerts[openAlerts.length - 1].id)}
              className="h-9 shrink-0 rounded-lg bg-[#c83322] px-3.5 text-xs font-semibold text-white hover:bg-[#a82819]"
            >
              Acknowledge
            </button>
          </div>
        )}

        {tab === "patient" && (
          <>
            {/* 1. Why: the model's own top drivers for this score */}
            <section className="rounded-xl border border-stone-200 bg-white p-4">
              <h2 className="mb-2.5 text-sm font-semibold text-stone-900">
                Why the risk is {tier ? TIER_LABEL[tier].toLowerCase() : "not scored yet"}
              </h2>
              {drivers.length === 0 ? (
                <p className="text-xs text-stone-500">No model drivers available yet.</p>
              ) : (
                  <ul className="space-y-1.5">
                    {drivers.slice(0, 5).map((d) => {
                      const widthPct = Math.min(50, (Math.abs(d.shap) / maxAbsShap) * 50);
                      const positive = d.shap >= 0;
                      return (
                        <li key={d.feature} className="grid grid-cols-[1.5fr_1fr_44px] items-center gap-2 text-xs">
                          <span className="truncate text-stone-800">
                            <b>{d.feature}</b>
                            {d.value != null && d.value !== "" && (
                              <span className="text-stone-500"> {String(d.value)}</span>
                            )}
                          </span>
                          <span className="relative h-2 rounded bg-stone-100">
                            <span className="absolute -bottom-0.5 -top-0.5 left-1/2 w-px bg-stone-400" />
                            <span
                              className={`absolute bottom-0 top-0 rounded ${positive ? "bg-[#c83322]" : "bg-[#2d66a3]"}`}
                              style={{
                                width: `${widthPct}%`,
                                ...(positive ? { left: "50%" } : { right: "50%" }),
                              }}
                            />
                          </span>
                          <span
                            className={`text-right font-mono font-medium ${
                              positive ? "text-[#a22417]" : "text-[#2d66a3]"
                            }`}
                          >
                            {positive ? "+" : "−"}
                            {Math.abs(d.shap).toFixed(2)}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
              )}
            </section>

            {/* 2. What to do: guideline-cited actions from the reasoning pipeline */}
            <section className="rounded-xl border border-stone-200 bg-white p-4">
              <h2 className="mb-2 text-sm font-semibold text-stone-900">Recommended actions</h2>
              <CitedBullets items={p.analysis?.actions} empty="Guideline-backed actions appear here once the analysis finishes." onCite={setCite} />
            </section>

            {/* 3 and 4: compact */}
            <div className="grid gap-3 xl:grid-cols-2">
              <OrderTests patient={p} />

              <section className="rounded-xl border border-stone-200 bg-white p-3.5">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-stone-900">
                    Notes{conversation.length ? ` (${conversation.length})` : ""}
                  </h2>
                  <div className="flex items-center gap-1.5">
                    <Link
                      href={`/tablet/${encodeURIComponent(p.id)}`}
                      className="rounded-md px-2 py-1 text-xs font-medium text-stone-500 hover:bg-stone-100 hover:text-stone-900"
                    >
                      Tablet →
                    </Link>
                    <button
                      type="button"
                      onClick={() => setComposerOpen((o) => !o)}
                      className={`h-8 rounded-lg px-3 text-xs font-semibold ${
                        composerOpen ? "bg-stone-900 text-white" : "border border-stone-300 bg-white text-stone-900 hover:bg-stone-50"
                      }`}
                    >
                      {composerOpen ? "Close" : "New note"}
                    </button>
                  </div>
                </div>

                {composerOpen && (
                  <div className="mb-2.5">
                    <CareTeamVoiceComposer patientId={p.id} bed={p.bed} patientLanguage={p.language} />
                  </div>
                )}

                {conversation.length === 0 ? (
                  <p className="text-xs text-stone-500">No notes yet.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {(notesOpen ? conversation : conversation.slice(0, 2)).map((c) =>
                      c.kind === "from" ? (
                        <li key={c.r.id} className="rounded-lg bg-stone-50 px-3 py-2 text-xs">
                          <span className="text-stone-500">
                            <b className="text-stone-700">Patient</b> · {languageName(c.r.language)} · {formatClock(c.r.submittedAt)}
                          </span>
                          <p className="mt-0.5 text-sm text-stone-900">
                            {c.r.englishText ? `“${c.r.englishText}”` : c.r.originalText}
                            {c.r.bodyMap.length > 0 && (
                              <span className="ml-1 text-xs font-semibold text-[#a22417]">
                                · {c.r.bodyMap.map(bodyRegionLabel).join(", ")}
                              </span>
                            )}
                          </p>
                        </li>
                      ) : c.kind === "nurse" ? (
                        <li key={c.n.id} className="rounded-lg bg-[#fffaf0] px-3 py-2 text-xs">
                          <span className="text-[#864f00]">
                            <b>To nurse</b> · {formatClock(c.n.sentAt)}
                            {c.n.seenAt ? ` · seen ${formatClock(c.n.seenAt)}` : " · not seen yet"}
                          </span>
                          <p className="mt-0.5 text-sm text-stone-900">{c.n.text}</p>
                        </li>
                      ) : (
                        <li key={c.m.id} className="rounded-lg bg-[#f1f6fc] px-3 py-2 text-xs">
                          <span className="text-[#4a6a90]">
                            <b className="text-[#1d4f8a]">To patient</b> · in {languageName(c.m.language)} · {formatClock(c.m.sentAt)}
                            {c.m.readAt ? " · read" : " · not read yet"}
                          </span>
                          <p className="mt-0.5 text-sm text-stone-900">“{c.m.originalText}”</p>
                        </li>
                      ),
                    )}
                  </ul>
                )}
                {conversation.length > 2 && (
                  <button
                    type="button"
                    onClick={() => setNotesOpen((o) => !o)}
                    className="mt-1.5 text-xs font-medium text-blue-700 hover:underline"
                  >
                    {notesOpen ? "Show fewer" : `Show all ${conversation.length}`}
                  </button>
                )}
              </section>
            </div>
          </>
        )}

        {tab === "timeline" && (
          <>
            <div className="grid gap-4 lg:grid-cols-2">
            <section className="rounded-xl border border-stone-200 bg-white p-4">
              <h2 className="mb-2.5 text-sm font-semibold text-stone-900">Clinical timeline</h2>
              {events.length === 0 ? (
                <p className="text-sm text-stone-500">No timeline events recorded yet.</p>
              ) : (
                <ol className="divide-y divide-stone-100 text-sm">
                  {events.map((e) => (
                    <li key={e.id} className="flex items-start gap-3 py-2">
                      <span className="w-12 shrink-0 font-mono text-xs text-stone-500">
                        {formatClock(e.availableAt)}
                      </span>
                      <span className="rounded bg-stone-100 px-1.5 py-0.5 font-mono text-[10px] uppercase text-stone-600">
                        {e.kind.replace("_", " ")}
                      </span>
                      <span className="flex-1 text-stone-800">
                        <b>{e.label}</b> {e.value}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </section>

              <section className="rounded-xl border border-stone-200 bg-white p-4">
                <h2 className="mb-2.5 text-sm font-semibold text-stone-900">Risk trend</h2>
                <RiskChart history={p.riskHistory} />
              </section>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <section className="rounded-xl border border-stone-200 bg-white p-4">
                <h2 className="mb-2.5 text-sm font-semibold text-stone-900">Admission note</h2>
                <p className="max-h-72 overflow-auto whitespace-pre-wrap text-sm leading-relaxed text-stone-800">
                  {p.note || "No note recorded."}
                </p>
              </section>
            <section className="rounded-xl border border-stone-200 bg-white p-4">
              <h2 className="mb-2.5 text-sm font-semibold text-stone-900">Missing / imputed fields</h2>
              {p.model?.imputedFields.length ? (
                <div className="flex flex-wrap gap-1.5">
                  {p.model.imputedFields.map((f) => (
                    <span key={f} className="rounded-full border border-stone-200 bg-stone-50 px-2.5 py-0.5 text-xs text-stone-600">
                      {f}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-stone-500">No imputed fields listed.</p>
              )}
            </section>
            </div>
          </>
        )}
      </div>

      {cite && (
        <aside
          aria-label="Guideline passage"
          className="absolute bottom-0 right-0 top-0 z-20 w-full max-w-sm overflow-auto border-l border-stone-200 bg-white p-5 shadow-xl"
        >
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-stone-900">{cite.source}</h3>
            <button type="button" onClick={() => setCite(null)} aria-label="Close passage" className="rounded-md px-2 py-1 text-stone-500 hover:bg-stone-100">
              ✕
            </button>
          </div>
          <blockquote className="my-3 border-l-2 border-blue-600 bg-stone-50 px-3.5 py-3 text-sm leading-relaxed text-stone-800">
            {cite.text || cite.passage}
          </blockquote>
          {cite.text && cite.passage && cite.passage !== cite.text && (
            <details className="text-xs text-stone-600">
              <summary className="cursor-pointer font-medium">Full passage</summary>
              <p className="mt-2 whitespace-pre-wrap leading-relaxed">{cite.passage.replace(/<[^>]+>/g, " ").replace(/\$\^\{[^}]*\}\$/g, "")}</p>
            </details>
          )}
        </aside>
      )}
    </div>
  );
}

/** Supports both standalone /patients/[id] route AND embedded drill-in inside ClinicianWorkspace. */
export function PatientDetail({
  patientId,
  patient: propPatient,
  onBack,
  onAckAlert,
}: {
  patientId: string;
  patient?: Patient;
  onBack?: () => void;
  onAckAlert?: (alertId: string) => void;
}) {
  const { patient: fetched, loading, error, refresh } = usePatient(propPatient ? null : patientId);
  const active = propPatient ?? fetched;

  async function handleAck(alertId: string) {
    if (onAckAlert) {
      onAckAlert(alertId);
      return;
    }
    await acknowledgePatientAlerts(active ? [active] : [], alertId);
    await refresh();
  }

  if (!propPatient && loading) {
    return <div className="p-8 text-sm text-stone-500">Loading patient…</div>;
  }
  if (!active) {
    return <div className="p-8 text-sm text-stone-500">{error ?? "Patient not found."}</div>;
  }
  return <DetailBody patient={active} onBack={onBack} onAckAlert={(id) => void handleAck(id)} />;
}
