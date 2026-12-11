"use client";

import Link from "next/link";
import { useState } from "react";
import { TREATMENT_PLAN_HEADER, type Citation, type CitedText, type Patient } from "@/shared/types";
import { riskLevel } from "@/shared/risk";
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
import { PatientVoiceNote } from "./PatientVoiceNote";

type Tab = "patient" | "timeline";
const LANGUAGE_NAMES: Record<string, string> = { en: "English", fr: "French", hi: "Hindi", pa: "Punjabi" };
const languageName = (code: string) => LANGUAGE_NAMES[code] ?? code;

function Loading({ label }: { label: string }) {
  return (
    <p className="flex items-center gap-2 text-xs text-[#6b5852]" role="status">
      <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[#dfcac2] border-t-[#6b5852]" aria-hidden />
      {label}
    </p>
  );
}

/** undefined = still running (spinner), null = the analysis failed, [] = nothing found in the guidelines. */
function CitedBullets({ items, onCite }: { items: CitedText[] | null | undefined; onCite: (c: Citation) => void }) {
  if (items === undefined) return <Loading label="Checking the guidelines…" />;
  if (items === null) return <p className="text-xs text-[#6b5852]">Guideline reasoning unavailable.</p>;
  if (!items.length) return <p className="text-xs text-[#6b5852]">None found in the guidelines.</p>;
  return (
    <ul className="list-disc space-y-1 pl-4 text-sm leading-snug text-[#3c241c]">
      {items.map((item, i) => (
        <li key={i}>
          {item.text}
          <Cites citations={item.citations} onCite={onCite} />
        </li>
      ))}
    </ul>
  );
}

/** Numbered citation marks for one statement (one per source); each opens the guideline passage. */
function Cites({ citations, onCite }: { citations: Citation[]; onCite: (c: Citation) => void }) {
  const seen = new Set<string>();
  return citations
    .filter((c) => !seen.has(c.sourceId) && seen.add(c.sourceId))
    .map((c, j) => (
      <button
        key={c.sourceId}
        type="button"
        onClick={() => onCite(c)}
        title={c.source}
        className="ml-1 align-super text-[10px] font-semibold text-[#8e4a36] hover:underline"
      >
        [{j + 1}]
      </button>
    ));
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
  // A reasoning section: its items, null if the analysis failed, undefined while it is still running.
  const panel = (k: "whyMi" | "whyNotMi" | "actions") => (p.analysis ? p.analysis[k] : p.analysisError ? null : undefined);
  const delta = recentDeltaPct(p);
  const mismatch = isNonCardiacMismatch(p);
  const openAlerts = unackedAlerts(p);
  const drivers = p.model?.topDrivers ?? [];
  const maxAbsShap = Math.max(0.01, ...drivers.map((d) => Math.abs(d.shap)));
  const events = [...p.events].sort((a, b) => (a.availableAt < b.availableAt ? 1 : -1));
  const pendingTests = openOrders(p).length;
  const latestReport = p.reports.at(-1);
  // The conversation with the patient: their tablet reports and the care team's notes, newest first
  const conversation = [
    ...p.reports.slice(0, -1).map((r) => ({ kind: "from" as const, at: r.submittedAt, r })), // latest is shown on top
    ...(p.messages ?? []).map((m) => ({ kind: "to" as const, at: m.sentAt, m })),
    ...(p.nurseNotes ?? []).map((n) => ({ kind: "nurse" as const, at: n.sentAt, n })),
  ].sort((a, b) => (a.at < b.at ? 1 : -1));

  const topBorder =
    tier === "high" ? "border-t-[#c83322]" : tier === "elevated" ? "border-t-[#b86e00]" : "border-t-[#4f8c66]";
  const pctTone =
    tier === "high" ? "text-[#b42318]" : tier === "elevated" ? "text-[#9a5b00]" : "text-[#241a17]";
  const pillTone =
    tier === "high"
      ? "bg-[#b42318] text-[#fffbf9]"
      : tier === "elevated"
      ? "bg-[#b86e00] text-[#fffbf9]"
      : "bg-[#edf6f0] text-[#2d6344]";

  return (
    <div className="relative flex h-full min-h-0 flex-col bg-[#fdf5f1]">
      {/* Calm Patient Header */}
      <header className={`flex flex-wrap items-center justify-between gap-4 border-b border-[#e8d6cf] border-t-4 bg-[#fffbf9] px-6 py-3.5 ${topBorder}`}>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            {onBack ? (
              <button
                type="button"
                onClick={onBack}
                className="rounded-md px-1.5 py-1 text-sm font-semibold text-[#6b5852] hover:bg-[#f5e5df] hover:text-[#241a17]"
              >
                ← Queue
              </button>
            ) : (
              <Link
                href="/"
                className="rounded-md px-1.5 py-1 text-sm font-semibold text-[#6b5852] hover:bg-[#f5e5df] hover:text-[#241a17]"
              >
                ← Ward board
              </Link>
            )}
            <span className="h-4 w-px bg-[#e8d6cf]" />
            <span className="rounded bg-[#3c241c] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#fffbf9]">
              Bed {p.bed}
            </span>
            <h1 className="text-lg font-semibold text-[#241a17]">{patientTitle(p)}</h1>
          </div>
          {mismatch && (
            <div className="mt-1.5">
              <span className="inline-flex items-center rounded-full border border-[#e6c4be] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#b42318]">
                Non-cardiac admission · High MI risk
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-3">
          <span className={`font-mono text-3xl font-semibold ${pctTone}`}>{formatPct(prob)}</span>
          <div className="flex flex-col items-end gap-0.5">
            {tier ? (
              <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${pillTone}`}>
                {TIER_LABEL[tier]}
              </span>
            ) : (
              <span className="rounded-full bg-[#f5e5df] px-2.5 py-0.5 text-[11px] font-medium text-[#6b5852]">
                Unscored
              </span>
            )}
            {Math.abs(delta) >= 0.5 && (
              <span className={`font-mono text-[11px] ${delta > 0 ? "text-[#b42318]" : "text-[#8e4a36]"}`}>
                {delta > 0 ? `↑${delta}` : `↓${Math.abs(delta)}`} pts
              </span>
            )}
          </div>
        </div>
      </header>

      {/* Clean Underline Tabs */}
      <div className="flex items-center justify-between border-b border-[#e8d6cf] bg-[#fffbf9] px-6">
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
                  ? "font-semibold text-[#241a17] after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-[#8e4a36]"
                  : "font-medium text-[#6b5852] hover:text-[#241a17]"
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
          <div className="flex items-center gap-3 rounded-xl border border-[#e6c4be] bg-white px-4 py-3 text-sm text-[#b42318]">
            <div className="flex-1 space-y-1">
              {openAlerts.map((a) => (
                <div key={a.id}>
                  <b>
                    {a.reason === "red_flag" ? "Red flag" : a.reason === "clinical_concern" ? "Clinical concern" : "Threshold alert"} ({formatClock(a.sentAt)}):
                  </b>{" "}
                  {a.message}
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => onAckAlert(openAlerts[openAlerts.length - 1].id)}
              className="h-9 shrink-0 rounded-lg bg-[#b42318] px-3.5 text-[11px] font-semibold text-[#fffbf9] hover:bg-[#a82819]"
            >
              Mark seen
            </button>
          </div>
        )}

        {tab === "patient" && (
          <>
            {latestReport && <PatientVoiceNote key={latestReport.id} patientId={p.id} report={latestReport} featured />}

            {/* 1. Why: the model's own top drivers for this score */}
            <section className="rounded-xl border border-[#e8d6cf] bg-[#fffbf9] p-4">
              <h2 className="mb-2.5 text-sm font-semibold text-[#241a17]">
                Why the risk is {tier ? TIER_LABEL[tier].toLowerCase() : "not scored yet"}
              </h2>
              {drivers.length === 0 ? (
                <p className="text-[11px] text-[#6b5852]">No model drivers available yet.</p>
              ) : (
                  <ul className="space-y-1.5">
                    {drivers.slice(0, 5).map((d) => {
                      const widthPct = Math.min(50, (Math.abs(d.shap) / maxAbsShap) * 50);
                      const positive = d.shap >= 0;
                      return (
                        <li key={d.feature} className="grid grid-cols-[1.5fr_1fr_44px] items-center gap-2 text-[11px]">
                          <span className="truncate text-[#3c241c]">
                            <b>{d.feature}</b>
                            {d.value != null && d.value !== "" && (
                              <span className="text-[#6b5852]"> {String(d.value)}</span>
                            )}
                          </span>
                          <span className="relative h-2 rounded bg-[#f5e5df]">
                            <span className="absolute -bottom-0.5 -top-0.5 left-1/2 w-px bg-[#b89a90]" />
                            <span
                              className={`absolute bottom-0 top-0 rounded ${positive ? "bg-[#b42318]" : "bg-[#2d66a3]"}`}
                              style={{
                                width: `${widthPct}%`,
                                ...(positive ? { left: "50%" } : { right: "50%" }),
                              }}
                            />
                          </span>
                          <span
                            className={`text-right font-mono font-medium ${
                              positive ? "text-[#b42318]" : "text-[#2d66a3]"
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
              <div className="mt-3 grid gap-3 border-t border-[#f0e2dc] pt-3 md:grid-cols-2">
                <div>
                  <h3 className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-[#b42318]">Why it may be MI</h3>
                  <CitedBullets items={panel("whyMi")} onCite={setCite} />
                </div>
                <div>
                  <h3 className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-[#6b5852]">Why it may not be MI</h3>
                  <CitedBullets items={panel("whyNotMi")} onCite={setCite} />
                </div>
              </div>
            </section>

            {/* 2. What to do: guideline-cited actions from the reasoning pipeline */}
            <section className="rounded-xl border border-[#e8d6cf] bg-[#fffbf9] p-4">
              <h2 className="mb-2 text-sm font-semibold text-[#241a17]">Recommended actions</h2>
              <CitedBullets items={panel("actions")} onCite={setCite} />
              {p.model && riskLevel(p.model.probability) !== "low" && p.treatmentPlan == null && (
                <div className="mt-3 border-t border-dashed border-[#e8d6cf] pt-3">
                  <Loading label="Finding guideline treatment options…" />
                </div>
              )}
              {!!p.treatmentPlan?.length && (
                <div className="mt-3 border-t border-dashed border-[#e8d6cf] pt-3">
                  <h3 className="text-sm font-semibold text-[#241a17]">Treatment options</h3>
                  <p className="mb-2 text-xs text-[#6b5852]">{TREATMENT_PLAN_HEADER}</p>
                  <ul className="list-disc space-y-2 pl-4 text-sm leading-snug text-[#3c241c]">
                    {p.treatmentPlan.map((t, i) => (
                      <li key={i}>
                        {t.treatment.text}
                        <Cites citations={t.treatment.citations} onCite={setCite} />
                        {t.benefit && (
                          <div className="text-xs text-[#4a322a]">
                            <b>Reported benefit:</b> {t.benefit.text}
                            <Cites citations={t.benefit.citations} onCite={setCite} />
                          </div>
                        )}
                        {t.caution && (
                          <div className="text-xs text-[#9a5b00]">
                            <b>Caution:</b> {t.caution.text}
                            <Cites citations={t.caution.citations} onCite={setCite} />
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>

            {/* 3 and 4: compact */}
            <div className="grid gap-3 xl:grid-cols-2">
              <OrderTests patient={p} />

              <section className="rounded-xl border border-[#e8d6cf] bg-[#fffbf9] p-3.5">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-[#241a17]">
                    Notes{conversation.length ? ` (${conversation.length})` : ""}
                  </h2>
                  <div className="flex items-center gap-1.5">
                    <Link
                      href={`/tablet/${encodeURIComponent(p.id)}`}
                      className="rounded-md px-2 py-1 text-[11px] font-medium text-[#6b5852] hover:bg-[#f5e5df] hover:text-[#241a17]"
                    >
                      Tablet →
                    </Link>
                    <button
                      type="button"
                      onClick={() => setComposerOpen((o) => !o)}
                      className={`h-8 rounded-lg px-3 text-[11px] font-semibold ${
                        composerOpen ? "bg-[#3c241c] text-[#fffbf9]" : "border border-[#dfcac2] bg-[#fffbf9] text-[#241a17] hover:bg-[#f5e5df]"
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
                  <p className="text-[11px] text-[#6b5852]">No notes yet.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {(notesOpen ? conversation : conversation.slice(0, 2)).map((c) =>
                      c.kind === "from" ? (
                        <li key={c.r.id}>
                          <PatientVoiceNote patientId={p.id} report={c.r} />
                        </li>
                      ) : c.kind === "nurse" ? (
                        <li key={c.n.id} className="rounded-lg bg-[#fffaf0] px-3 py-2 text-[11px]">
                          <span className="text-[#9a5b00]">
                            <b>To nurse</b> · {formatClock(c.n.sentAt)}
                            {c.n.seenAt ? ` · seen ${formatClock(c.n.seenAt)}` : " · not seen yet"}
                          </span>
                          <p className="mt-0.5 text-sm text-[#241a17]">{c.n.text}</p>
                        </li>
                      ) : (
                        <li key={c.m.id} className="rounded-lg bg-[#f1f6fc] px-3 py-2 text-[11px]">
                          <span className="text-[#4a6a90]">
                            <b className="text-[#1d4f8a]">To patient</b> · in {languageName(c.m.language)} · {formatClock(c.m.sentAt)}
                            {c.m.readAt ? " · read" : " · not read yet"}
                          </span>
                          <p className="mt-0.5 text-sm text-[#241a17]">“{c.m.originalText}”</p>
                        </li>
                      ),
                    )}
                  </ul>
                )}
                {conversation.length > 2 && (
                  <button
                    type="button"
                    onClick={() => setNotesOpen((o) => !o)}
                    className="mt-1.5 text-[11px] font-medium text-[#8e4a36] hover:underline"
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
            <section className="rounded-xl border border-[#e8d6cf] bg-[#fffbf9] p-4">
              <h2 className="mb-2.5 text-sm font-semibold text-[#241a17]">Clinical timeline</h2>
              {events.length === 0 ? (
                <p className="text-sm text-[#6b5852]">No timeline events recorded yet.</p>
              ) : (
                <ol className="divide-y divide-[#f0e2dc] text-sm">
                  {events.map((e) => (
                    <li key={e.id} className="flex items-start gap-3 py-2">
                      <span className="w-12 shrink-0 font-mono text-[11px] text-[#6b5852]">
                        {formatClock(e.availableAt)}
                      </span>
                      <span className="rounded bg-[#f5e5df] px-1.5 py-0.5 font-mono text-[10px] uppercase text-[#6b5852]">
                        {e.kind.replace("_", " ")}
                      </span>
                      <span className="flex-1 text-[#3c241c]">
                        <b>{e.label}</b> {e.value}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </section>

              <section className="rounded-xl border border-[#e8d6cf] bg-[#fffbf9] p-4">
                <h2 className="mb-2.5 text-sm font-semibold text-[#241a17]">Risk trend</h2>
                <RiskChart history={p.riskHistory} />
              </section>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <section className="rounded-xl border border-[#e8d6cf] bg-[#fffbf9] p-4">
                <h2 className="mb-2.5 text-sm font-semibold text-[#241a17]">Admission note</h2>
                <p className="max-h-72 overflow-auto whitespace-pre-wrap text-sm leading-relaxed text-[#3c241c]">
                  {p.note || "No note recorded."}
                </p>
              </section>
            <section className="rounded-xl border border-[#e8d6cf] bg-[#fffbf9] p-4">
              <h2 className="mb-2.5 text-sm font-semibold text-[#241a17]">Missing / imputed fields</h2>
              {p.model?.imputedFields.length ? (
                <div className="flex flex-wrap gap-1.5">
                  {p.model.imputedFields.map((f) => (
                    <span key={f} className="rounded-full border border-[#e8d6cf] bg-[#fdf5f1] px-2.5 py-0.5 text-[11px] text-[#6b5852]">
                      {f}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-[#6b5852]">No imputed fields listed.</p>
              )}
            </section>
            </div>
          </>
        )}
      </div>

      {cite && (
        <aside
          aria-label="Guideline passage"
          className="absolute bottom-0 right-0 top-0 z-20 w-full max-w-sm overflow-auto border-l border-[#e8d6cf] bg-[#fffbf9] p-5 shadow-xl"
        >
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#241a17]">{cite.source}</h3>
            <button type="button" onClick={() => setCite(null)} aria-label="Close passage" className="rounded-md px-2 py-1 text-[#6b5852] hover:bg-[#f5e5df]">
              ✕
            </button>
          </div>
          <blockquote className="my-3 border-l-2 border-[#8e4a36] bg-[#fdf5f1] px-3.5 py-3 text-sm leading-relaxed text-[#3c241c]">
            {cite.text || cite.passage}
          </blockquote>
          {cite.text && cite.passage && cite.passage !== cite.text && (
            <details className="text-[11px] text-[#6b5852]">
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
    return <div className="p-8 text-sm text-[#6b5852]">Loading patient…</div>;
  }
  if (!active) {
    return <div className="p-8 text-sm text-[#6b5852]">{error ?? "Patient not found."}</div>;
  }
  return <DetailBody patient={active} onBack={onBack} onAckAlert={(id) => void handleAck(id)} />;
}
