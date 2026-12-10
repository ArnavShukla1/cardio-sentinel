/**
 * CARDIOLOGIST WORKSPACE — Dr. Adaeze Okafor, MD
 * Automatically generated structured referral summary: patient history,
 * symptoms, ECG findings and troponin progression — with clinician review.
 */
import { ClipboardCheck, HeartPulse, ShieldCheck, Sparkles } from "lucide-react";
import { useAppStore } from "../../store/useAppStore";
import { visibleLabs } from "../../services/simulatedAi";
import { fmtClock } from "../../lib/format";
import { TroponinChart } from "../../components/charts/TroponinChart";
import { ClinicalTimeline } from "../../components/timeline/ClinicalTimeline";
import { HandoffPanel } from "../../components/handoff/HandoffPanel";
import {
  AiDraftNote,
  Badge,
  Button,
  Card,
  CardHeader,
  DemoNote,
  SectionLabel,
  SkeletonLines,
  ValueRow,
} from "../../components/ui";

export function CardiologistWorkspace() {
  const referral = useAppStore((s) => s.referral);
  const generatingReferral = useAppStore((s) => s.generatingReferral);
  const generateReferral = useAppStore((s) => s.generateReferral);
  const confirmReferral = useAppStore((s) => s.confirmReferral);
  const labs = useAppStore((s) => s.labs);
  const patient = useAppStore((s) => s.patient);
  const simTime = useAppStore((s) => s.simTime);
  const timeline = useAppStore((s) => s.timeline);

  const troponin = visibleLabs(labs, simTime).filter((l) => l.name.startsWith("hs-Troponin"));
  const repeatAvailable = troponin.some((t) => t.priorValue !== undefined);

  return (
    <div className="space-y-5">
      <Card highlight={referral !== null && repeatAvailable}>
        <CardHeader
          title="Structured cardiology referral — auto-generated"
          subtitle="Assembled by simulated AI from the shared patient record at referral time (09:35). Review for accuracy before it is treated as the referral of record."
          icon={<ClipboardCheck size={16} />}
          actions={
            referral ? (
              referral.reviewedBy ? (
                <Badge tone="ok">
                  <ShieldCheck size={11} /> Reviewed by {referral.reviewedBy}
                </Badge>
              ) : (
                <Badge tone="watch">pending your review</Badge>
              )
            ) : (
              <Button
                size="sm"
                variant="primary"
                disabled={generatingReferral}
                onClick={() => void generateReferral()}
              >
                <Sparkles size={13} />
                {generatingReferral ? "Generating…" : "Generate referral summary"}
              </Button>
            )
          }
        />
        <div className="px-5 py-4">
          {generatingReferral && (
            <div className="rounded-lg border border-indigo-100 bg-indigo-50/40 px-4 py-3">
              <p className="mb-2 text-xs font-medium text-indigo-700">
                Simulated AI assembling referral from shared record…
              </p>
              <SkeletonLines lines={5} />
            </div>
          )}

          {!generatingReferral && !referral && (
            <DemoNote>
              Generates the structured referral summary the product would produce for a real
              pathway-triggered cardiology consult — drawn from the same shared record every other
              role is working from.
            </DemoNote>
          )}

          {referral && !generatingReferral && (
            <div className="animate-fade-up space-y-5">
              <div className="flex flex-wrap gap-x-6 gap-y-1.5 rounded-lg bg-surface-sunken px-4 py-3 text-[13px]">
                <span className="font-semibold text-ink-900">{patient.name}</span>
                <span className="text-ink-500">
                  {patient.age} · male · MRN {patient.mrn}
                </span>
                <span className="text-ink-500">
                  {patient.ward}, {patient.bed}
                </span>
                <span className="text-ink-500">Admitted 08:00 · referral 09:35</span>
              </div>

              <div className="grid gap-5 md:grid-cols-2">
                <div>
                  <SectionLabel>Patient history</SectionLabel>
                  <ul className="mt-1.5 space-y-1.5">
                    {referral.history.map((h) => (
                      <li key={h} className="text-[13px] leading-relaxed text-ink-700">
                        • {h}
                      </li>
                    ))}
                  </ul>
                  <div className="mt-4">
                    <SectionLabel>Symptoms</SectionLabel>
                    <ul className="mt-1.5 space-y-1.5">
                      {referral.symptoms.map((s) => (
                        <li key={s} className="text-[13px] leading-relaxed text-ink-700">
                          • {s}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
                <div>
                  <SectionLabel>ECG findings</SectionLabel>
                  <ul className="mt-1.5 space-y-1.5">
                    {referral.ecgFindings.map((e) => (
                      <li key={e} className="text-[13px] leading-relaxed text-ink-700">
                        • {e}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div>
                <SectionLabel>Troponin progression</SectionLabel>
                <div className="mt-2 grid gap-5 md:grid-cols-2">
                  <TroponinChart labs={troponin} />
                  <div>
                    <ValueRow label="Narrative" value={<span className="whitespace-normal">{referral.troponinNarrative}</span>} />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
                {referral.reviewedBy ? (
                  <p className="text-xs font-medium text-green-700">
                    Reviewed for accuracy by {referral.reviewedBy}
                    {referral.reviewedAt ? ` at ${fmtClock(referral.reviewedAt)}` : ""} — logged on
                    the shared timeline.
                  </p>
                ) : (
                  <>
                    <Button variant="success" size="sm" onClick={confirmReferral}>
                      <ShieldCheck size={13} /> Review & confirm accuracy
                    </Button>
                    <span className="text-[11px] text-ink-500">
                      Confirming records your review on the shared timeline.
                    </span>
                  </>
                )}
              </div>
              <AiDraftNote />
            </div>
          )}
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <HandoffPanel contextLabel="the cardiology take-over" />
        <Card>
          <CardHeader
            title="Shared clinical timeline"
            subtitle="Same record as every other role — results, referrals and approvals arrive here in real time."
            icon={<HeartPulse size={16} />}
          />
          <ClinicalTimeline events={timeline} compact maxHeight="20rem" showFilters={false} />
        </Card>
      </div>
    </div>
  );
}
