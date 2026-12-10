/**
 * PHYSICIAN WORKSPACE — Dr. Elena Chen, MD
 * Six-hour MI probability (preserved admission-time output), model
 * explainability, clinical timeline, missing information and a
 * guideline-grounded assessment.
 */
import { useState } from "react";
import { Activity, FileQuestion, HeartPulse, ListChecks, Sparkles } from "lucide-react";
import { useAppStore } from "../../store/useAppStore";
import { visibleLabs } from "../../services/simulatedAi";
import { fmtClock } from "../../lib/format";
import { PredictionCard } from "../../components/prediction/PredictionCard";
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
  StatTile,
  ValueRow,
} from "../../components/ui";

export function PhysicianWorkspace() {
  const labs = useAppStore((s) => s.labs);
  const vitals = useAppStore((s) => s.vitals);
  const simTime = useAppStore((s) => s.simTime);
  const timeline = useAppStore((s) => s.timeline);

  const visible = visibleLabs(labs, simTime);
  const troponin = visible.filter((l) => l.name.startsWith("hs-Troponin"));
  const repeat = troponin.find((t) => t.priorValue !== undefined);
  const lastVitals = vitals[vitals.length - 1];

  return (
    <div className="space-y-5">
      <PredictionCard />

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Post-admission observations */}
        <Card
          className="lg:col-span-2"
          highlight={repeat !== undefined}
        >
          <CardHeader
            title="Post-admission observations — tracked separately"
            subtitle="Labs and rounds recorded after 08:00. They inform the team but never modify the preserved admission-time prediction."
            icon={<Activity size={16} />}
            actions={
              repeat ? (
                <Badge tone="critical">
                  Δ +{Math.round(repeat.value - (repeat.priorValue ?? 0))} ng/L — rising
                </Badge>
              ) : (
                <Badge tone="neutral">repeat troponin pending (12:00)</Badge>
              )
            }
          />
          <div className="grid gap-5 px-5 py-4 md:grid-cols-2">
            <div>
              <SectionLabel>hs-Troponin T progression (ng/L)</SectionLabel>
              <div className="mt-2">
                <TroponinChart labs={troponin} />
              </div>
            </div>
            <div>
              <SectionLabel>Latest results visible on the simulated clock</SectionLabel>
              <div className="mt-1.5">
                {visible.map((l) => (
                  <ValueRow
                    key={l.id}
                    label={`${l.name} · ${fmtClock(l.resultedAt)}`}
                    value={
                      <span
                        className={
                          l.flagged === "critical"
                            ? "font-semibold text-severity-critical"
                            : l.flagged === "raised"
                            ? "text-amber-700"
                            : "text-ink-900"
                        }
                      >
                        {l.value} {l.unit}
                        {l.status === "acknowledged" && (
                          <span className="ml-1.5 text-[10.5px] font-normal text-green-700">
                            ✓ ack {l.acknowledgedBy}
                          </span>
                        )}
                      </span>
                    }
                  />
                ))}
              </div>
              {repeat && (
                <div className="mt-3">
                  <StatTile
                    label="Delta vs 08:10 sample"
                    value={`+${Math.round(repeat.value - (repeat.priorValue ?? 0))} ng/L`}
                    unit={`over ~${Math.round((repeat.resultedAt - (troponin[0]?.resultedAt ?? repeat.resultedAt)) / 3_600_000)}h`}
                    tone="critical"
                  />
                </div>
              )}
              <DemoNote>
                Acknowledgement tracking is performed by nursing; the checkmark shows who has
                confirmed sight of each result on the shared record.
              </DemoNote>
            </div>
          </div>
        </Card>

        {/* Missing information */}
        <MissingInfoCard />
      </div>

      {/* Guideline-grounded assessment */}
      <GuidelineAssessmentCard />

      <div className="grid gap-5 lg:grid-cols-2">
        <HandoffPanel contextLabel="the cardiology review at 13:00" />

        <Card>
          <CardHeader
            title="Current status round-up"
            subtitle="Auto-assembled from the shared record for quick physician review."
            icon={<ListChecks size={16} />}
          />
          <div className="grid grid-cols-2 gap-2 px-5 py-4">
            <StatTile label="Pain (last round)" value={`${lastVitals?.painScore ?? "—"}/10`} tone={(lastVitals?.painScore ?? 0) >= 5 ? "watch" : "ok"} />
            <StatTile label="BP (last round)" value={lastVitals ? `${lastVitals.systolic}/${lastVitals.diastolic}` : "—"} unit="mmHg" />
            <StatTile label="Cardiology review" value="13:00" unit="scheduled" />
            <StatTile label="Timeline events" value={timeline.length} />
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader
          title="Shared clinical timeline"
          subtitle="The single timestamped record for the whole team — nurse observations, results and approvals all land here."
          icon={<HeartPulse size={16} />}
        />
        <ClinicalTimeline events={timeline} maxHeight="26rem" />
      </Card>
    </div>
  );
}

/* ------------------------- Missing information ------------------------- */

function MissingInfoCard() {
  const gaps = useAppStore((s) => s.infoGaps);
  const requestInfoGap = useAppStore((s) => s.requestInfoGap);

  return (
    <Card>
      <CardHeader
        title="Missing information"
        subtitle="Documentation gaps flagged by the model and the care team. Follow-ups appear on the shared timeline."
        icon={<FileQuestion size={16} />}
      />
      <ul className="divide-y divide-slate-100">
        {gaps.map((g) => (
          <li key={g.id} className="px-5 py-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[13px] font-medium text-ink-900">{g.label}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-ink-500">{g.detail}</p>
              </div>
              {g.requested ? (
                <Badge tone="brand">requested</Badge>
              ) : (
                <Button size="sm" variant="secondary" onClick={() => requestInfoGap(g.id)}>
                  Request
                </Button>
              )}
            </div>
            {g.requested && g.requestedAt && (
              <p className="mt-1 text-[11px] tabular-nums text-ink-500">
                requested at {fmtClock(g.requestedAt)} — logged on shared timeline
              </p>
            )}
          </li>
        ))}
      </ul>
      <div className="px-5 pb-4">
        <DemoNote>
          The admission model surfaced family history as a data gap; requesting outstanding
          information keeps the record complete for the whole team.
        </DemoNote>
      </div>
    </Card>
  );
}

/* --------------------- Guideline-grounded assessment --------------------- */

function GuidelineAssessmentCard() {
  const [generated, setGenerated] = useState(false);
  const simTime = useAppStore((s) => s.simTime);
  const timeline = useAppStore((s) => s.timeline);

  return (
    <Card>
      <CardHeader
        title="Guideline-grounded assessment"
        subtitle="Assembled from the institution-configured chest-pain pathway checklist. No live guideline citations are shown in this demo — production content is configured by clinical governance."
        icon={<Sparkles size={16} />}
        actions={
          <Button size="sm" variant="primary" onClick={() => setGenerated(true)} disabled={generated}>
            <Sparkles size={13} /> {generated ? "Generated" : "Generate assessment"}
          </Button>
        }
      />
      <div className="px-5 py-4">
        {!generated ? (
          <DemoNote>
            Generates a simulated, pathway-status assessment for demonstration. It documents workflow
            status only — it does not produce clinical recommendations or cite guideline documents.
          </DemoNote>
        ) : (
          <div className="animate-fade-up space-y-3">
            <ul className="space-y-2">
              {[
                {
                  ok: true,
                  text: "Serial troponin protocol initiated; admission sample resulted 09:05 with repeat scheduled per pathway timing.",
                },
                {
                  ok: true,
                  text: "Triage ECG documented with ST-segment changes; serial ECG ordered and tracked in outstanding investigations.",
                },
                {
                  ok: timeline.some((t) => t.category === "lab" && t.title.includes("342")),
                  text: "Repeat troponin broadcast — rising delta visible on the shared record; post-admission observation, preserved prediction unchanged.",
                },
                {
                  ok: timeline.some((t) => t.category === "referral"),
                  text: "Cardiology referral initiated and accepted; review scheduled 13:00.",
                },
                {
                  ok: false,
                  text: "Pharmacist medication reconciliation in progress — discussion points pending prescriber review.",
                },
              ].map((row, i) => (
                <li key={i} className="flex items-start gap-2.5">
                  <span
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                      row.ok ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"
                    }`}
                  >
                    {row.ok ? "✓" : "…"}
                  </span>
                  <p className="text-[13px] leading-relaxed text-ink-700">{row.text}</p>
                </li>
              ))}
            </ul>
            <p className="text-[11px] text-ink-500">
              Assessment generated {fmtClock(simTime)} (simulated clock) · pathway items are
              configured demo content · clinical decisions remain the responsibility of the treating
              clinician.
            </p>
            <AiDraftNote />
          </div>
        )}
      </div>
    </Card>
  );
}
