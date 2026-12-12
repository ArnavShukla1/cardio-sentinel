"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { TREATMENT_PLAN_HEADER, type Citation, type CitedText, type Patient } from "@/shared/types";
import { riskLevel } from "@/shared/risk";
import {
  TIER_LABEL,
  bandLevel,
  formatClock,
  formatPct,
  isNonCardiacMismatch,
  openOrders,
  patientTitle,
  recentDeltaPct,
  riskBand,
  usePatient,
} from "@/frontend/lib/api";
import { RiskChart } from "./RiskChart";
import { CareTeamVoiceComposer } from "./CareTeamVoiceComposer";
import { OrderTests } from "./OrderTests";
import { PatientAvatar } from "@/frontend/components/PatientAvatar";
import { PatientVoiceNote } from "./PatientVoiceNote";

type Tab = "patient" | "timeline";
const LANGUAGE_NAMES: Record<string, string> = { en: "English", fr: "French", hi: "Hindi", pa: "Punjabi" };
const languageName = (code: string) => LANGUAGE_NAMES[code] ?? code;

function riskBadgeTokens(probability: number | null | undefined) {
  const band = riskBand(probability);
  if (band === "urgent") {
    return {
      label: "Critical",
      badgeCls: "border border-[#e4aba3] bg-[#fdeceb] text-[#991b1b]",
      dotCls: "bg-[#b42318]",
      pctText: "text-[#991b1b]",
    };
  }
  if (band === "watch") {
    return {
      label: "Watch",
      badgeCls: "border border-[#e2c683] bg-[#fdf6e3] text-[#7a4600]",
      dotCls: "bg-[#c87d14]",
      pctText: "text-[#7a4600]",
    };
  }
  if (band === "calm") {
    return {
      label: "Stable",
      badgeCls: "border border-[#a8d1b8] bg-[#edf6f0] text-[#194d30]",
      dotCls: "bg-[#194d30]",
      pctText: "text-[#194d30]",
    };
  }
  return {
    label: "Scoring",
    badgeCls: "border border-[#d8d1c5] bg-[#efebe3] text-[#6b5852]",
    dotCls: "bg-[#8e7b73]",
    pctText: "text-[#6b5852]",
  };
}

function Loading({ label }: { label: string }) {
  return (
    <p className="flex items-center gap-2.5 text-[15px] text-[#5c4b45]" role="status">
      <span
        className="h-4 w-4 animate-spin rounded-full border-2 border-[#d8d1c5] border-t-[#5c4b45]"
        aria-hidden
      />
      {label}
    </p>
  );
}

/** Numbered citation pills for one statement (one per source); each opens the guideline passage. */
function Cites({ citations, onCite }: { citations: Citation[]; onCite: (c: Citation) => void }) {
  const seen = new Set<string>();
  return citations
    .filter((c) => !seen.has(c.sourceId) && seen.add(c.sourceId))
    .map((c, j) => (
      <button
        key={c.sourceId}
        type="button"
        onClick={() => onCite(c)}
        title={`View guideline source: ${c.source}`}
        className="ml-1.5 inline-flex items-center rounded-md border border-[#ded7cc] bg-[#f4efe7] px-2 py-0.5 align-baseline font-mono text-xs font-semibold text-[#3c241c] transition hover:border-[#3c241c] hover:bg-[#3c241c] hover:text-[#fffefb] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3c241c]"
      >
        {j + 1}
      </button>
    ));
}

/** undefined = still running (spinner), null = the analysis failed, [] = nothing found in the guidelines. */
function CitedBullets({
  items,
  onCite,
  emptyLabel = "None noted in the guidelines.",
}: {
  items: CitedText[] | null | undefined;
  onCite: (c: Citation) => void;
  emptyLabel?: string;
}) {
  if (items === undefined) return <Loading label="Checking the guidelines…" />;
  if (items === null) return <p className="text-[15px] text-[#5c4b45]">Guideline reasoning unavailable.</p>;
  if (!items.length) return <p className="text-[15px] text-[#6b5852]">{emptyLabel}</p>;
  return (
    <ul className="space-y-3 text-base leading-relaxed text-[#241a17]">
      {items.map((item, i) => (
        <li key={i} className="flex gap-3">
          <span className="mt-2.5 h-2 w-2 shrink-0 rounded-full bg-[#8f7b73]" aria-hidden />
          <span className="min-w-0 flex-1">
            {item.text}
            <Cites citations={item.citations} onCite={onCite} />
          </span>
        </li>
      ))}
    </ul>
  );
}

function DetailBody({
  patient: p,
  onBack,
}: {
  patient: Patient;
  onBack?: () => void;
}) {
  const [tab, setTab] = useState<Tab>("patient");
  const [cite, setCite] = useState<Citation | null>(null);
  const [notesExpanded, setNotesExpanded] = useState(false);

  // Close the citation drawer on Escape without bubbling out to close the patient chart
  useEffect(() => {
    if (!cite) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setCite(null);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [cite]);

  const prob = p.model?.probability ?? null;
  const tier = riskLevel(prob);
  const badge = riskBadgeTokens(prob);
  const panel = (k: "whyMi" | "whyNotMi" | "actions") =>
    p.analysis ? p.analysis[k] : p.analysisError ? null : undefined;
  const delta = recentDeltaPct(p);
  const mismatch = isNonCardiacMismatch(p);
  const drivers = p.model?.topDrivers ?? [];
  const maxAbsShap = Math.max(0.01, ...drivers.map((d) => Math.abs(d.shap)));
  const events = [...p.events].sort((a, b) => (a.availableAt < b.availableAt ? 1 : -1));
  const pendingTests = openOrders(p).length;
  const latestReport = p.reports.at(-1);

  const conversation = [
    ...p.reports.slice(0, -1).map((r) => ({ kind: "from" as const, at: r.submittedAt, r })),
    ...(p.messages ?? []).map((m) => ({ kind: "to" as const, at: m.sentAt, m })),
    ...(p.nurseNotes ?? []).map((n) => ({ kind: "nurse" as const, at: n.sentAt, n })),
  ].sort((a, b) => (a.at < b.at ? 1 : -1));

  const colour = bandLevel(prob);
  const topBorder =
    colour === "high" ? "border-t-[#c83322]" : colour === "elevated" ? "border-t-[#b86e00]" : "border-t-[#4f8c66]";

  const demo = [p.age != null ? String(p.age) : null, p.sex].filter(Boolean).join("");
  const subtitle = [demo, p.admissionReason.trim()].filter(Boolean).join(" · ");

  function handleTabKeyDown(e: React.KeyboardEvent, current: Tab) {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      setTab(current === "patient" ? "timeline" : "patient");
    }
  }

  return (
    <div className="relative flex h-full min-h-0 flex-1 flex-col bg-[#f7f4ee] text-[#241a17]">
      {/* Spacious, Immediate Patient Header */}
      <header className={`border-b border-[#e3ddd3] border-t-4 bg-[#fffefb] ${topBorder}`}>
        <div className="mx-auto flex w-full max-w-[1380px] flex-wrap items-center justify-between gap-4 px-5 py-3.5 sm:px-8 sm:py-4">
          <div className="flex min-w-0 items-center gap-4">
            {onBack ? (
              <button
                type="button"
                onClick={onBack}
                className="inline-flex min-h-[44px] shrink-0 items-center rounded-xl px-3.5 text-base font-semibold text-[#5c4b45] transition hover:bg-[#efebe3] hover:text-[#241a17] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3c241c]"
              >
                ← Back
              </button>
            ) : (
              <Link
                href="/"
                className="inline-flex min-h-[44px] shrink-0 items-center rounded-xl px-3.5 text-base font-semibold text-[#5c4b45] transition hover:bg-[#efebe3] hover:text-[#241a17] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3c241c]"
              >
                ← Ward board
              </Link>
            )}

            <span className="hidden h-8 w-px bg-[#e3ddd3] sm:block" aria-hidden />
            <PatientAvatar name={p.name} sex={p.sex} age={p.age} size={52} />

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="rounded-lg bg-[#3c241c] px-3 py-1 font-mono text-[13px] font-bold text-[#fffefb]">
                  Bed {p.bed}
                </span>
                <h1 className="truncate text-2xl font-semibold tracking-tight text-[#241a17] sm:text-[26px]">
                  {p.name || patientTitle(p)}
                </h1>
              </div>

              <div className="mt-1 flex flex-wrap items-center gap-3">
                {p.name && subtitle && (
                  <p className="text-base text-[#5c4b45]">{subtitle}</p>
                )}
                {mismatch && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e2c683] bg-[#fdf6e3] px-3 py-0.5 text-[13px] font-semibold text-[#7a4600]">
                    <span className="h-2 w-2 rounded-full bg-[#c87d14]" aria-hidden />
                    Non-cardiac admission · High MI risk
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <span
              className={`font-mono text-4xl font-bold leading-none tracking-tight tabular-nums sm:text-[44px] ${badge.pctText}`}
            >
              {formatPct(prob)}
            </span>
            <div className="flex flex-col items-start gap-1">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-sm font-semibold leading-none ${badge.badgeCls}`}
              >
                <span className={`h-2 w-2 rounded-full ${badge.dotCls}`} aria-hidden />
                {tier ? `${TIER_LABEL[tier]} · ${badge.label}` : badge.label}
              </span>
              {Math.abs(delta) >= 0.5 && (
                <span
                  className={`font-mono text-[13px] font-semibold tabular-nums ${
                    delta > 0 ? "text-[#7a4600]" : "text-[#194d30]"
                  }`}
                >
                  {delta > 0 ? `↑ ${delta}` : `↓ ${Math.abs(delta)}`} pts
                </span>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Clean Underline Tabs + Bedside Tablet Shortcut (standalone route only) */}
      <div className="border-b border-[#e3ddd3] bg-[#fffefb]">
        <div className="mx-auto flex w-full max-w-[1380px] items-center justify-between gap-4 px-5 sm:px-8">
          <div className="flex gap-7" role="tablist" aria-label="Patient chart sections">
            {(
              [
                [
                  "patient",
                  pendingTests ? `Overview · ${pendingTests} test${pendingTests > 1 ? "s" : ""} pending` : "Overview",
                ],
                ["timeline", `Timeline (${p.events.length})`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                id={`tab-${id}`}
                type="button"
                role="tab"
                aria-selected={tab === id}
                aria-controls={`panel-${id}`}
                tabIndex={tab === id ? 0 : -1}
                onClick={() => setTab(id)}
                onKeyDown={(e) => handleTabKeyDown(e, id)}
                className={`relative inline-flex min-h-[46px] items-center text-base transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#3c241c] ${
                  tab === id
                    ? "font-semibold text-[#241a17] after:absolute after:inset-x-0 after:bottom-0 after:h-[3px] after:bg-[#3c241c]"
                    : "font-medium text-[#5c4b45] hover:text-[#241a17]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {!onBack && (
            <Link
              href={`/tablet/${encodeURIComponent(p.id)}`}
              className="inline-flex min-h-[40px] items-center rounded-xl px-3.5 text-[15px] font-semibold text-[#5c4b45] transition hover:bg-[#efebe3] hover:text-[#241a17] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3c241c]"
            >
              Patient tablet →
            </Link>
          )}
        </div>
      </div>

      {/* Main Scrollable Body */}
      <div className="flex-1 overflow-auto">
        <div className="mx-auto w-full max-w-[1380px] px-5 py-5 sm:px-8 sm:py-6">
          {tab === "patient" && (
            <div
              id="panel-patient"
              role="tabpanel"
              aria-labelledby="tab-patient"
              className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.22fr)_minmax(430px,0.95fr)]"
            >
              {/* Left Column: Clinical Review */}
              <div className="space-y-6">
                {latestReport && (
                  <PatientVoiceNote key={latestReport.id} patientId={p.id} report={latestReport} featured />
                )}

                {/* 1. Why the risk is high / elevated / low */}
                <section className="rounded-2xl border border-[#e3ddd3] bg-[#fffefb] p-6 sm:p-7">
                  <div className="mb-5 flex flex-wrap items-baseline justify-between gap-3">
                    <h2 className="text-xl font-semibold tracking-tight text-[#241a17]">
                      Why the risk is {tier ? TIER_LABEL[tier].toLowerCase() : "not scored yet"}
                    </h2>
                    {drivers.length > 0 && (
                      <div className="flex items-center gap-4 text-sm text-[#5c4b45]">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-full bg-[#b42318]" aria-hidden />
                          Raises risk
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-full bg-[#1d5b9c]" aria-hidden />
                          Lowers risk
                        </span>
                      </div>
                    )}
                  </div>

                  {drivers.length === 0 ? (
                    <p className="text-[15px] text-[#5c4b45]">No model drivers available yet.</p>
                  ) : (
                    <ul className="divide-y divide-[#f2ece3]">
                      {drivers.slice(0, 5).map((d) => {
                        const widthPct = Math.min(50, (Math.abs(d.shap) / maxAbsShap) * 50);
                        const positive = d.shap >= 0;
                        return (
                          <li
                            key={d.feature}
                            className="grid grid-cols-1 gap-2.5 py-3.5 sm:grid-cols-[minmax(0,1.2fr)_minmax(150px,1fr)_64px] sm:items-center sm:gap-4"
                          >
                            <div className="min-w-0 text-base leading-snug">
                              <span className="font-semibold text-[#241a17]">{d.feature}</span>
                              {d.value != null && d.value !== "" && (
                                <span className="ml-2 text-[#5c4b45]">{String(d.value)}</span>
                              )}
                            </div>

                            <div className="relative h-3.5 rounded-full bg-[#efeae1]" aria-hidden>
                              <span className="absolute -bottom-0.5 -top-0.5 left-1/2 w-0.5 -translate-x-1/2 rounded-full bg-[#bfb1a6]" />
                              <span
                                className={`absolute bottom-0 top-0 rounded-full ${
                                  positive ? "bg-[#b42318]" : "bg-[#1d5b9c]"
                                }`}
                                style={{
                                  width: `${Math.max(widthPct, 2)}%`,
                                  ...(positive ? { left: "50%" } : { right: "50%" }),
                                }}
                              />
                            </div>

                            <span
                              className={`font-mono text-[15px] font-semibold tabular-nums sm:text-right ${
                                positive ? "text-[#b42318]" : "text-[#1d5b9c]"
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

                  <div className="mt-6 grid gap-6 border-t border-[#ece6dc] pt-6 md:grid-cols-2">
                    <div>
                      <h3 className="mb-3 flex items-center gap-2 text-base font-semibold text-[#241a17]">
                        <span className="h-2.5 w-2.5 rounded-full bg-[#b42318]" aria-hidden />
                        Why it may be MI
                      </h3>
                      <CitedBullets items={panel("whyMi")} onCite={setCite} />
                    </div>
                    <div>
                      <h3 className="mb-3 flex items-center gap-2 text-base font-semibold text-[#241a17]">
                        <span className="h-2.5 w-2.5 rounded-full bg-[#6b5852]" aria-hidden />
                        Why it may not be MI
                      </h3>
                      <CitedBullets items={panel("whyNotMi")} onCite={setCite} />
                    </div>
                  </div>
                </section>

                {/* 2. Recommended actions & treatment options */}
                <section className="rounded-2xl border border-[#e3ddd3] bg-[#fffefb] p-6 sm:p-7">
                  <h2 className="mb-4 text-xl font-semibold tracking-tight text-[#241a17]">
                    Recommended actions
                  </h2>
                  <CitedBullets items={panel("actions")} onCite={setCite} />

                  {p.model && riskLevel(p.model.probability) !== "low" && p.treatmentPlan == null && (
                    <div className="mt-5 border-t border-[#ece6dc] pt-5">
                      <Loading label="Finding guideline treatment options…" />
                    </div>
                  )}

                  {!!p.treatmentPlan?.length && (
                    <div className="mt-6 border-t border-[#ece6dc] pt-6">
                      <h3 className="text-lg font-semibold text-[#241a17]">Treatment options</h3>
                      <p className="mt-1 mb-4 text-[15px] leading-relaxed text-[#5c4b45]">
                        {TREATMENT_PLAN_HEADER}
                      </p>
                      <ul className="space-y-4">
                        {p.treatmentPlan.map((t, i) => (
                          <li key={i} className="rounded-xl border border-[#ece6dc] bg-[#faf8f4] p-4 sm:p-5">
                            <p className="text-base font-medium leading-relaxed text-[#241a17]">
                              {t.treatment.text}
                              <Cites citations={t.treatment.citations} onCite={setCite} />
                            </p>
                            {t.benefit && (
                              <p className="mt-2.5 text-[15px] leading-relaxed text-[#194d30]">
                                <strong className="font-semibold">Reported benefit:</strong> {t.benefit.text}
                                <Cites citations={t.benefit.citations} onCite={setCite} />
                              </p>
                            )}
                            {t.caution && (
                              <p className="mt-1.5 text-[15px] leading-relaxed text-[#7a4600]">
                                <strong className="font-semibold">Caution:</strong> {t.caution.text}
                                <Cites citations={t.caution.citations} onCite={setCite} />
                              </p>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </section>
              </div>

              {/* Right Column: Take Action (Quick Voice Note + Order a Test — always surfaced & sticky) */}
              <div className="space-y-5 xl:sticky xl:top-5">
                <section
                  aria-labelledby="quick-note-heading"
                  className="rounded-2xl border border-[#e3ddd3] bg-[#fffefb] p-5 sm:p-6"
                >
                  <div className="mb-3 flex items-baseline justify-between gap-2">
                    <h2 id="quick-note-heading" className="text-xl font-semibold tracking-tight text-[#241a17]">
                      Quick voice note
                    </h2>
                    {conversation.length > 0 && (
                      <span className="text-sm font-medium text-[#5c4b45]">
                        {conversation.length} sent
                      </span>
                    )}
                  </div>

                  <CareTeamVoiceComposer patientId={p.id} bed={p.bed} patientLanguage={p.language} />

                  {conversation.length > 0 && (
                    <div className="mt-5 border-t border-[#ece6dc] pt-4">
                      <h3 className="mb-3 text-sm font-semibold text-[#5c4b45]">Recent notes</h3>
                      <ul className="space-y-2.5">
                        {(notesExpanded ? conversation : conversation.slice(0, 3)).map((c) =>
                          c.kind === "from" ? (
                            <li key={c.r.id}>
                              <PatientVoiceNote patientId={p.id} report={c.r} />
                            </li>
                          ) : c.kind === "nurse" ? (
                            <li
                              key={c.n.id}
                              className="rounded-xl border border-[#efe2c4] bg-[#fdf8ed] px-4 py-3.5"
                            >
                              <div className="flex flex-wrap items-center gap-x-2 text-[13px] text-[#7a4600]">
                                <strong className="font-semibold">To nurse</strong>
                                <span>· {formatClock(c.n.sentAt)}</span>
                                <span>· {c.n.seenAt ? `Seen ${formatClock(c.n.seenAt)}` : "Not seen yet"}</span>
                              </div>
                              <p className="mt-1 text-base leading-snug text-[#241a17]">{c.n.text}</p>
                            </li>
                          ) : (
                            <li
                              key={c.m.id}
                              className="rounded-xl border border-[#d6e4f4] bg-[#f4f8fd] px-4 py-3.5"
                            >
                              <div className="flex flex-wrap items-center gap-x-2 text-[13px] text-[#3f5f87]">
                                <strong className="font-semibold text-[#163d6b]">To patient</strong>
                                <span>· {languageName(c.m.language)}</span>
                                <span>· {formatClock(c.m.sentAt)}</span>
                                <span>· {c.m.readAt ? "Read" : "Not read yet"}</span>
                              </div>
                              <p className="mt-1 text-base leading-snug text-[#241a17]">“{c.m.originalText}”</p>
                            </li>
                          ),
                        )}
                      </ul>
                      {conversation.length > 3 && (
                        <button
                          type="button"
                          onClick={() => setNotesExpanded((v) => !v)}
                          className="mt-2.5 min-h-[38px] rounded-lg px-1 text-sm font-semibold text-[#3c241c] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3c241c]"
                        >
                          {notesExpanded ? "Show fewer notes" : `Show all ${conversation.length} notes`}
                        </button>
                      )}
                    </div>
                  )}
                </section>

                <OrderTests patient={p} />
              </div>
            </div>
          )}

          {tab === "timeline" && (
            <div
              id="panel-timeline"
              role="tabpanel"
              aria-labelledby="tab-timeline"
              className="space-y-6"
            >
              <div className="grid gap-6 lg:grid-cols-2">
                <section className="rounded-2xl border border-[#e3ddd3] bg-[#fffefb] p-6 sm:p-7">
                  <h2 className="mb-4 text-xl font-semibold tracking-tight text-[#241a17]">
                    Clinical timeline
                  </h2>
                  {events.length === 0 ? (
                    <p className="text-base text-[#5c4b45]">No timeline events recorded yet.</p>
                  ) : (
                    <ol className="divide-y divide-[#f0eae1]">
                      {events.map((e) => (
                        <li key={e.id} className="flex items-start gap-3 py-3 text-base">
                          <span className="w-14 shrink-0 pt-0.5 font-mono text-[13px] tabular-nums text-[#5c4b45]">
                            {formatClock(e.availableAt)}
                          </span>
                          <span className="shrink-0 rounded-md bg-[#efebe3] px-2.5 py-0.5 font-mono text-xs font-semibold uppercase text-[#5c4b45]">
                            {e.kind.replace("_", " ")}
                          </span>
                          <span className="min-w-0 flex-1 leading-snug text-[#241a17]">
                            <strong className="font-semibold">{e.label}</strong>{" "}
                            <span className="text-[#5c4b45]">{e.value}</span>
                          </span>
                        </li>
                      ))}
                    </ol>
                  )}
                </section>

                <section className="rounded-2xl border border-[#e3ddd3] bg-[#fffefb] p-6 sm:p-7">
                  <h2 className="mb-4 text-xl font-semibold tracking-tight text-[#241a17]">
                    Risk trend
                  </h2>
                  <RiskChart history={p.riskHistory} />
                </section>
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <section className="rounded-2xl border border-[#e3ddd3] bg-[#fffefb] p-6 sm:p-7">
                  <h2 className="mb-4 text-xl font-semibold tracking-tight text-[#241a17]">
                    Admission note
                  </h2>
                  <p className="max-h-80 overflow-auto whitespace-pre-wrap text-base leading-relaxed text-[#241a17]">
                    {p.note || "No note recorded."}
                  </p>
                </section>

                <section className="rounded-2xl border border-[#e3ddd3] bg-[#fffefb] p-6 sm:p-7">
                  <h2 className="mb-4 text-xl font-semibold tracking-tight text-[#241a17]">
                    Missing / imputed fields
                  </h2>
                  {p.model?.imputedFields.length ? (
                    <div className="flex flex-wrap gap-2">
                      {p.model.imputedFields.map((f) => (
                        <span
                          key={f}
                          className="rounded-full border border-[#e3ddd3] bg-[#faf8f4] px-3.5 py-1 text-sm font-medium text-[#5c4b45]"
                        >
                          {f}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-base text-[#5c4b45]">No imputed fields listed.</p>
                  )}
                </section>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Guideline Citation Drawer */}
      {cite && (
        <aside
          role="dialog"
          aria-label="Guideline passage"
          className="absolute bottom-0 right-0 top-0 z-20 w-full max-w-md overflow-auto border-l border-[#e3ddd3] bg-[#fffefb] p-6 shadow-xl"
        >
          <div className="mb-4 flex items-center justify-between gap-3">
            <h3 className="text-base font-semibold text-[#241a17]">{cite.source}</h3>
            <button
              type="button"
              onClick={() => setCite(null)}
              aria-label="Close guideline passage"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-[#5c4b45] transition hover:bg-[#efebe3] hover:text-[#241a17] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3c241c]"
            >
              ✕
            </button>
          </div>
          <blockquote className="my-4 rounded-r-xl border-l-4 border-[#3c241c] bg-[#f7f4ee] px-4 py-3.5 text-base leading-relaxed text-[#241a17]">
            {cite.text || cite.passage}
          </blockquote>
          {cite.text && cite.passage && cite.passage !== cite.text && (
            <details className="text-sm text-[#5c4b45]">
              <summary className="cursor-pointer py-1 font-semibold text-[#241a17]">Full passage</summary>
              <p className="mt-2 whitespace-pre-wrap leading-relaxed">
                {cite.passage.replace(/<[^>]+>/g, " ").replace(/\$\^\{[^}]*\}\$/g, "")}
              </p>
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
}: {
  patientId: string;
  patient?: Patient;
  onBack?: () => void;
}) {
  const { patient: fetched, loading, error } = usePatient(propPatient ? null : patientId);
  const active = propPatient ?? fetched;

  if (!propPatient && loading) {
    return <div className="p-8 text-base text-[#5c4b45]">Loading patient…</div>;
  }
  if (!active) {
    return <div className="p-8 text-base text-[#5c4b45]">{error ?? "Patient not found."}</div>;
  }
  return <DetailBody patient={active} onBack={onBack} />;
}
