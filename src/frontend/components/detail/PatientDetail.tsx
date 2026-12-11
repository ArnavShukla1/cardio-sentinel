"use client";

import Link from "next/link";
import { useState } from "react";
import type { Citation, CitedText, Patient } from "@/shared/types";
import { TREATMENT_PLAN_HEADER } from "@/shared/types";
import { ALERT_THRESHOLD, riskLevel } from "@/shared/risk";
import { bodyRegionLabel } from "@/shared/bodyMap";
import {
  TIER_LABEL,
  acknowledgePatientAlerts,
  formatClock,
  formatPct,
  isNearThreshold,
  isNonCardiacMismatch,
  patientTitle,
  recentDeltaPct,
  unackedAlerts,
  usePatient,
} from "@/frontend/lib/api";
import { RiskChart } from "./RiskChart";
import { CareTeamVoiceComposer } from "./CareTeamVoiceComposer";

type Tab = "plan" | "reports" | "timeline";

function InlineCitations({
  citations,
  onOpen,
}: {
  citations: Citation[];
  onOpen: (c: Citation) => void;
}) {
  if (!citations.length) return null;
  const seen = new Set<string>();
  const unique = citations.filter((c) => {
    const key = `${c.sourceId}:${c.source}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return (
    <span className="ml-1 inline-flex flex-wrap gap-1">
      {unique.map((c) => (
        <button
          key={c.sourceId + c.source}
          type="button"
          onClick={() => onOpen(c)}
          className="text-xs font-medium text-[#8e4a36] hover:underline"
          title={c.source}
        >
          [{c.source}]
        </button>
      ))}
    </span>
  );
}

function Loading({ label }: { label: string }) {
  return (
    <p className="flex items-center gap-2 text-sm text-stone-500" role="status">
      <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-stone-300 border-t-stone-600" aria-hidden />
      {label}
    </p>
  );
}

/** undefined = still loading (spinner), null = failed, [] = nothing found in the guidelines. */
function CitedBulletList({
  items,
  onCite,
}: {
  items: CitedText[] | null | undefined;
  onCite: (c: Citation) => void;
}) {
  if (items === undefined) return <Loading label="Checking the guidelines…" />;
  if (items === null) return <p className="text-sm text-stone-500">Guideline reasoning unavailable.</p>;
  if (items.length === 0) {
    return <p className="text-sm text-stone-500">None found in the guidelines.</p>;
  }
  return (
    <ul className="list-disc space-y-1.5 pl-4 text-sm leading-relaxed text-stone-800">
      {items.map((item, i) => (
        <li key={i}>
          {item.text}
          <InlineCitations citations={item.citations} onOpen={onCite} />
        </li>
      ))}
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
  const [tab, setTab] = useState<Tab>("plan");
  const [cite, setCite] = useState<Citation | null>(null);
  const [voiceOpen, setVoiceOpen] = useState(false);

  const prob = p.model?.probability ?? null;
  const tier = riskLevel(prob);
  // A section: its items, null if the analysis failed, undefined while it is still running.
  const panel = (k: "whyMi" | "whyNotMi" | "actions") => (p.analysis ? p.analysis[k] : p.analysisError ? null : undefined);
  const delta = recentDeltaPct(p);
  const mismatch = isNonCardiacMismatch(p);
  const nearThresh = isNearThreshold(prob);
  const openAlerts = unackedAlerts(p);
  const drivers = p.model?.topDrivers ?? [];
  const maxAbsShap = Math.max(0.01, ...drivers.map((d) => Math.abs(d.shap)));
  const events = [...p.events].sort((a, b) => (a.availableAt < b.availableAt ? 1 : -1));
  const reports = [...p.reports].reverse();

  const pctTone =
    tier === "high" ? "text-[#b42318]" : tier === "elevated" ? "text-[#9a5b00]" : "text-stone-900";
  const pillTone =
    tier === "high"
      ? "border border-[#f1cac4] bg-[#fef3f2] text-[#b42318]"
      : tier === "elevated"
      ? "border border-[#eedcb4] bg-[#fef9ec] text-[#9a5b00]"
      : "border border-[#cfe2d6] bg-[#f2f8f4] text-[#2d6344]";

  return (
    <div className="relative flex h-full min-h-0 min-w-0 flex-col bg-[#fdf5f1]">
      {/* Calm Patient Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e8d6cf] bg-[#fffbf9] px-4 py-3 @[520px]:px-6 @[520px]:py-3.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            {onBack ? (
              <button
                type="button"
                onClick={onBack}
                className="rounded-md px-1.5 py-1 text-sm font-semibold text-[#6b5852] hover:bg-[#f5e5df] hover:text-[#241a17]"
              >
                ← See next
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
            <span className="rounded bg-[#3c241c] px-2 py-0.5 font-mono text-xs font-semibold text-[#fffbf9]">
              Bed {p.bed}
            </span>
            <h1 className="text-lg font-semibold text-[#241a17]">{patientTitle(p)}</h1>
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
      <div className="flex items-center justify-between overflow-x-auto border-b border-[#e8d6cf] bg-[#fffbf9] px-4 @[520px]:px-6">
        <div className="flex gap-5 whitespace-nowrap" role="tablist" aria-label="Patient sections">
          {(
            [
              ["plan", "Assessment & Plan"],
              ["reports", `Patient Reports (${p.reports.length})`],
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
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 @[520px]:px-6">
        {openAlerts.length > 0 && (
          <div className="flex items-center gap-3 rounded-xl border border-[#efb8b0] bg-[#fff1ef] px-4 py-3 text-sm text-[#a22417]">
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
              className="h-9 shrink-0 rounded-lg bg-[#c83322] px-3.5 text-xs font-semibold text-white hover:bg-[#a82819]"
            >
              Acknowledge
            </button>
          </div>
        )}

        {tab === "plan" && (
          <>
            {/* Plain Static Guideline-Cited Plan + Counterfactual Next Test */}
            <section className="rounded-xl border border-[#e8d6cf] bg-[#fffbf9] p-4">
              <h2 className="mb-2.5 text-sm font-semibold text-stone-900">Recommended plan</h2>
              <CitedBulletList
                items={panel("actions")}
                onCite={setCite}
              />

              {p.analysis?.nextTest && (
                <div className="mt-3 border-t border-dashed border-stone-200 pt-3 text-sm">
                  <span className="font-semibold text-stone-900">Which test next: </span>
                  <span className="font-medium text-stone-800">{p.analysis.nextTest.test}</span>
                  <span className="ml-2 text-xs text-stone-600">
                    If high → <b className="font-mono text-stone-900">{formatPct(p.analysis.nextTest.ifHigh)}</b> · If
                    normal → <b className="font-mono text-stone-900">{formatPct(p.analysis.nextTest.ifNormal)}</b>
                  </span>
                </div>
              )}

              {p.model && riskLevel(p.model.probability) !== "low" && p.treatmentPlan == null && (
                <div className="mt-3 border-t border-dashed border-stone-200 pt-3">
                  <Loading label="Finding guideline treatment options…" />
                </div>
              )}
              {!!p.treatmentPlan?.length && (
                <div className="mt-3 border-t border-dashed border-stone-200 pt-3">
                  <h3 className="text-sm font-semibold text-stone-900">Treatment options</h3>
                  <p className="mb-2 text-xs text-stone-600">{TREATMENT_PLAN_HEADER}</p>
                  <ul className="list-disc space-y-2 pl-4 text-sm leading-relaxed text-stone-800">
                    {p.treatmentPlan.map((t, i) => (
                      <li key={i}>
                        {t.treatment.text}
                        <InlineCitations citations={t.treatment.citations} onOpen={setCite} />
                        {t.benefit && (
                          <div className="text-xs text-stone-700">
                            <b>Reported benefit:</b> {t.benefit.text}
                            <InlineCitations citations={t.benefit.citations} onOpen={setCite} />
                          </div>
                        )}
                        {t.caution && (
                          <div className="text-xs text-[#864f00]">
                            <b>Caution:</b> {t.caution.text}
                            <InlineCitations citations={t.caution.citations} onOpen={setCite} />
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>

            <div className="grid gap-4 @[640px]:grid-cols-2">
              {/* Clinical Reasoning */}
              <section
                className={`rounded-xl border bg-[#fffbf9] p-4 ${
                  nearThresh ? "border-[#e5ce98] ring-1 ring-[#e5ce98]" : "border-[#e8d6cf]"
                }`}
              >
                <h2 className="mb-2.5 text-sm font-semibold text-stone-900">Clinical reasoning</h2>
                {nearThresh && (
                  <p className="mb-3 rounded-lg bg-[#fef7e8] px-3 py-1.5 text-xs font-medium text-[#864f00]">
                    Close to the {formatPct(ALERT_THRESHOLD)} alert threshold — weigh alternative causes.
                  </p>
                )}

                <div className="space-y-3">
                  <div>
                    <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-[#a22417]">
                      Why it may be MI
                    </div>
                    <CitedBulletList
                      items={panel("whyMi")}
                      onCite={setCite}
                    />
                  </div>
                  <div className="border-t border-stone-100 pt-3">
                    <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                      Why it may not be MI
                    </div>
                    <CitedBulletList
                      items={panel("whyNotMi")}
                      onCite={setCite}
                    />
                  </div>
                </div>
              </section>

              {/* Risk Trend & Top Model Drivers */}
              <section className="rounded-xl border border-[#e8d6cf] bg-[#fffbf9] p-4">
                <h2 className="mb-2.5 text-sm font-semibold text-stone-900">Risk trend &amp; top drivers</h2>
                <RiskChart history={p.riskHistory} />

                <div className="mt-3 border-t border-stone-100 pt-3">
                  {drivers.length === 0 ? (
                    <p className="text-xs text-stone-500">No model drivers available yet.</p>
                  ) : (
                    <ul className="space-y-2">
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
                </div>
              </section>
            </div>
          </>
        )}

        {tab === "reports" && (
          <div className="grid gap-4 @[640px]:grid-cols-2">
            <section className="rounded-xl border border-[#e8d6cf] bg-[#fffbf9] p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-stone-900">From patient</h2>
                <Link
                  href={`/tablet/${encodeURIComponent(p.id)}`}
                  className="inline-flex h-9 items-center rounded-lg border border-stone-300 bg-white px-3 text-xs font-semibold text-stone-800 hover:bg-stone-50"
                >
                  Open bedside tablet →
                </Link>
              </div>
              {reports.length === 0 ? (
                <p className="text-sm text-stone-500">No bedside reports submitted for Bed {p.bed} yet.</p>
              ) : (
                <div className="space-y-3">
                  {reports.map((r) => (
                    <div key={r.id} className="rounded-lg border border-stone-200 bg-stone-50 p-3.5 text-sm">
                      <div className="mb-1 text-xs text-stone-500">
                        Language: <b>{r.language}</b> · {formatClock(r.submittedAt)}
                      </div>
                      {r.originalText && <p className="font-medium text-stone-900">{r.originalText}</p>}
                      {r.englishText && r.englishText !== r.originalText && (
                        <p className="mt-1 text-stone-700">“{r.englishText}”</p>
                      )}
                      {r.bodyMap.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {r.bodyMap.map((id) => (
                            <span
                              key={id}
                              className="rounded-full border border-[#efb8b0] bg-[#fff1ef] px-2.5 py-0.5 text-xs font-semibold text-[#a22417]"
                            >
                              {bodyRegionLabel(id)}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-xl border border-[#e8d6cf] bg-[#fffbf9] p-4">
              <h2 className="mb-3 text-sm font-semibold text-stone-900">
                Sent to patient ({(p.messages ?? []).length})
              </h2>
              {!p.messages?.length ? (
                <p className="text-sm text-stone-500">
                  Use “Voice note to patient” below to record a translated bedside update.
                </p>
              ) : (
                <div className="space-y-3">
                  {[...p.messages].reverse().map((m) => (
                    <div key={m.id} className="rounded-lg border border-stone-200 bg-stone-50 p-3.5 text-sm">
                      <div className="mb-1 text-xs text-stone-500">
                        <b>{m.from}</b> · {m.language} · {formatClock(m.sentAt)}
                        {m.readAt ? ` · read ${formatClock(m.readAt)}` : " · not read yet"}
                      </div>
                      <p className="font-medium text-stone-900">“{m.originalText}”</p>
                      {m.translatedText !== m.originalText && (
                        <p className="mt-1 text-xs text-stone-600">{m.translatedText}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {tab === "timeline" && (
          <div className="grid gap-4 @[640px]:grid-cols-2">
            <section className="rounded-xl border border-[#e8d6cf] bg-[#fffbf9] p-4">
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

            <section className="rounded-xl border border-[#e8d6cf] bg-[#fffbf9] p-4">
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
        )}
      </div>

      {voiceOpen && (
        <CareTeamVoiceComposer
          patientId={p.id}
          bed={p.bed}
          onClose={() => setVoiceOpen(false)}
        />
      )}

      {/* Calm Unified Bottom Bar */}
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e8d6cf] bg-[#fffbf9] px-4 py-2.5 @[520px]:px-6">
        <button
          type="button"
          onClick={() => setVoiceOpen(!voiceOpen)}
          className={`h-10 rounded-lg px-4 text-sm font-semibold transition ${
            voiceOpen
              ? "bg-[#8e4a36] text-[#fffbf9]"
              : "border border-[#dfcac2] bg-[#fbdad0] text-[#3e1d13] hover:bg-[#f6cbc0]"
          }`}
        >
          Voice note to patient
        </button>
        <Link
          href={`/tablet/${encodeURIComponent(p.id)}`}
          className="inline-flex h-10 items-center rounded-lg border border-[#dfcac2] bg-[#fffbf9] px-3.5 text-sm font-semibold text-[#3c241c] hover:bg-[#f5e5df]"
        >
          Open bedside tablet
        </Link>
      </footer>

      {/* Citation Passage Drawer */}
      {cite && (
        <aside
          aria-label="Guideline passage"
          className="absolute bottom-0 right-0 top-0 z-20 w-full max-w-sm overflow-auto border-l border-[#e8d6cf] bg-[#fffbf9] p-5 shadow-xl"
        >
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#241a17]">{cite.source}</h3>
            <button
              type="button"
              onClick={() => setCite(null)}
              aria-label="Close passage"
              className="rounded-md px-2 py-1 text-[#6b5852] hover:bg-[#f5e5df]"
            >
              ✕
            </button>
          </div>
          <blockquote className="my-3 rounded-lg border border-[#e8d6cf] bg-[#fcf4f0] px-3.5 py-3 text-sm leading-relaxed text-[#241a17]">
            {cite.passage}
          </blockquote>
          <p className="font-mono text-xs text-[#6b5852]">Source ID: {cite.sourceId}</p>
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
