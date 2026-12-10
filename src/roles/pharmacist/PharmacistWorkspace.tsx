/**
 * PHARMACIST WORKSPACE — Sam Whitfield, PharmD
 * Medication reconciliation, kidney function, relevant comorbidities and
 * evidence-grounded medication considerations (discussion points only —
 * prescribing decisions remain with the clinician).
 */
import { Droplets, HeartPulse, Pill, ShieldCheck, Sparkles } from "lucide-react";
import { useAppStore } from "../../store/useAppStore";
import { visibleLabs } from "../../services/simulatedAi";
import { fmtClock } from "../../lib/format";
import { ClinicalTimeline } from "../../components/timeline/ClinicalTimeline";
import {
  AiDraftNote,
  Badge,
  Button,
  Card,
  CardHeader,
  DemoNote,
  SkeletonLines,
  StatTile,
} from "../../components/ui";

export function PharmacistWorkspace() {
  const patient = useAppStore((s) => s.patient);
  const labs = useAppStore((s) => s.labs);
  const simTime = useAppStore((s) => s.simTime);
  const considerations = useAppStore((s) => s.medConsiderations);
  const generatingMeds = useAppStore((s) => s.generatingMeds);
  const generateMedConsiderations = useAppStore((s) => s.generateMedConsiderations);
  const recordMedReview = useAppStore((s) => s.recordMedReview);
  const medReviewRecordedAt = useAppStore((s) => s.medReviewRecordedAt);
  const timeline = useAppStore((s) => s.timeline);

  const labsVisible = visibleLabs(labs, simTime);
  const creatinine = labsVisible.find((l) => l.name === "Creatinine");
  const hba1c = labsVisible.find((l) => l.name === "HbA1c");

  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-3">
        {/* Medication reconciliation */}
        <Card className="lg:col-span-2">
          <CardHeader
            title="Medication reconciliation"
            subtitle="Home medications vs inpatient orders, reconciled against the shared record."
            icon={<Pill size={16} />}
            actions={
              medReviewRecordedAt ? (
                <Badge tone="ok">
                  <ShieldCheck size={11} /> review completed {fmtClock(medReviewRecordedAt)}
                </Badge>
              ) : (
                <Badge tone="watch">reconciliation in progress</Badge>
              )
            }
          />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wide text-ink-500">
                  <th className="px-5 py-2.5 font-semibold">Medication</th>
                  <th className="px-3 py-2.5 font-semibold">Source</th>
                  <th className="px-3 py-2.5 font-semibold">Status</th>
                  <th className="px-5 py-2.5 font-semibold">Note</th>
                </tr>
              </thead>
              <tbody>
                {patient.medications.map((m) => (
                  <tr key={m.id} className="border-b border-slate-100 last:border-0">
                    <td className="px-5 py-3">
                      <p className="font-medium text-ink-900">
                        {m.name} {m.dose}
                      </p>
                      <p className="text-[11px] text-ink-500">
                        {m.route} · {m.schedule}
                      </p>
                    </td>
                    <td className="px-3 py-3">
                      <Badge tone={m.origin === "home" ? "neutral" : "brand"}>
                        {m.origin === "home" ? "home list" : "inpatient"}
                      </Badge>
                    </td>
                    <td className="px-3 py-3">
                      <StatusBadge status={m.status} />
                    </td>
                    <td className="px-5 py-3 text-xs leading-relaxed text-ink-500">{m.note ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-3">
            {medReviewRecordedAt ? (
              <p className="text-xs text-green-700">
                Reconciliation completed and shared to the care-team timeline at{" "}
                {fmtClock(medReviewRecordedAt)}.
              </p>
            ) : (
              <Button size="sm" variant="success" onClick={recordMedReview}>
                <ShieldCheck size={13} /> Record completed reconciliation
              </Button>
            )}
            <DemoNote>Medication data is synthetic demo content.</DemoNote>
          </div>
        </Card>

        {/* Kidney function + comorbidities */}
        <div className="space-y-5">
          <Card>
            <CardHeader
              title="Kidney function"
              subtitle="From the shared lab record (synthetic values)."
              icon={<Droplets size={16} />}
            />
            <div className="grid grid-cols-2 gap-2 px-5 py-4">
              <StatTile
                label="Creatinine"
                value={creatinine ? `${creatinine.value}` : "pending"}
                unit={creatinine?.unit}
                tone="neutral"
              />
              <StatTile label="eGFR (derived)" value="~72" unit="mL/min/1.73m²" tone="watch" />
            </div>
            <p className="px-5 pb-4 text-[11px] leading-relaxed text-ink-500">
              Renal values are relevant to several home medications; considerations flag them for
              prescriber discussion rather than recommending changes.
            </p>
          </Card>

          <Card>
            <CardHeader title="Relevant comorbidities" icon={<HeartPulse size={16} />} />
            <div className="space-y-2.5 px-5 py-4">
              {patient.comorbidities.map((c) => (
                <div key={c.id} className="rounded-lg border border-slate-200/80 bg-surface-sunken px-3 py-2.5">
                  <p className="text-[13px] font-medium text-ink-900">{c.label}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-ink-500">{c.detail}</p>
                </div>
              ))}
              {hba1c && (
                <p className="text-[11px] text-ink-500">
                  Latest HbA1c {hba1c.value} {hba1c.unit} (resulted {fmtClock(hba1c.resultedAt)}) —
                  synthetic demo value.
                </p>
              )}
            </div>
          </Card>
        </div>
      </div>

      {/* Medication considerations */}
      <Card>
        <CardHeader
          title="Medication considerations — simulated AI"
          subtitle="Evidence-grounded discussion points assembled from the shared record. They flag topics for the prescriber; they are not recommendations and never auto-apply."
          icon={<Sparkles size={16} />}
          actions={
            considerations.length === 0 ? (
              <Button
                size="sm"
                variant="primary"
                disabled={generatingMeds}
                onClick={() => void generateMedConsiderations()}
              >
                <Sparkles size={13} />
                {generatingMeds ? "Generating…" : "Generate considerations"}
              </Button>
            ) : (
              <Badge tone="indigo">{considerations.length} discussion points</Badge>
            )
          }
        />
        <div className="px-5 py-4">
          {generatingMeds && (
            <div className="rounded-lg border border-indigo-100 bg-indigo-50/40 px-4 py-3">
              <p className="mb-2 text-xs font-medium text-indigo-700">
                Simulated AI reviewing medications, renal function and comorbidities…
              </p>
              <SkeletonLines lines={4} />
            </div>
          )}
          {considerations.length > 0 && !generatingMeds && (
            <div className="animate-fade-up space-y-3">
              <div className="grid gap-3 md:grid-cols-2">
                {considerations.map((c) => (
                  <article
                    key={c.id}
                    className="rounded-lg border border-slate-200/80 bg-white px-4 py-3"
                  >
                    <p className="text-[13px] font-semibold leading-snug text-ink-900">
                      {c.title}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-ink-500">{c.detail}</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {c.relatedMedication && <Badge tone="brand">{c.relatedMedication}</Badge>}
                      {c.relatedComorbidity && <Badge tone="watch">{c.relatedComorbidity}</Badge>}
                      <Badge tone="neutral">for prescriber discussion</Badge>
                    </div>
                  </article>
                ))}
              </div>
              <AiDraftNote />
            </div>
          )}
          {considerations.length === 0 && !generatingMeds && (
            <DemoNote>
              Generates simulated, discussion-point-style considerations for demonstration. The demo
              does not fabricate dosing advice or cite specific guideline documents — production
              content would be grounded in the institution’s configured formulary and evidence base.
            </DemoNote>
          )}
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Shared clinical timeline"
          subtitle="New results and team actions appear here as the simulated clock advances."
          icon={<HeartPulse size={16} />}
        />
        <ClinicalTimeline events={timeline} compact maxHeight="20rem" showFilters={false} />
      </Card>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  if (status === "active") return <Badge tone="ok">active</Badge>;
  if (status === "pending-review") return <Badge tone="watch">pending review</Badge>;
  if (status === "held-for-review") return <Badge tone="critical">held for review</Badge>;
  return <Badge tone="neutral">discontinued</Badge>;
}
