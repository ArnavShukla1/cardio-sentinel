/**
 * NURSE WORKSPACE — Priya Sharma, RN
 * Patient intake summary, clinical observations, outstanding investigations,
 * new laboratory result notifications and acknowledgement tracking.
 */
import { useState } from "react";
import {
  BellRing,
  ClipboardList,
  FileText,
  ListChecks,
  PlusCircle,
  Stethoscope,
} from "lucide-react";
import { useAppStore } from "../../store/useAppStore";
import { visibleLabs } from "../../services/simulatedAi";
import { fmtClock, fmtDayTime, fmtMinutes, minutesBetween } from "../../lib/format";
import type { NewObservationInput } from "../../store/useAppStore";
import { ClinicalTimeline } from "../../components/timeline/ClinicalTimeline";
import { HandoffPanel } from "../../components/handoff/HandoffPanel";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHeader,
  DemoNote,
  SectionLabel,
  StatTile,
  ValueRow,
} from "../../components/ui";

export function NurseWorkspace() {
  const labs = useAppStore((s) => s.labs);
  const simTime = useAppStore((s) => s.simTime);
  const timeline = useAppStore((s) => s.timeline);

  const visible = visibleLabs(labs, simTime);
  const pendingAck = visible.filter((l) => l.broadcast && l.status === "resulted");
  const acked = visible.filter((l) => l.status === "acknowledged");

  return (
    <div className="space-y-5">
      {/* Acknowledgement queue */}
      {pendingAck.length > 0 ? (
        pendingAck.map((l) => (
          <Alert
            key={l.id}
            tone="urgent"
            title={`New result to acknowledge — ${l.name}: ${l.value} ${l.unit}`}
            actions={<AckButton labId={l.id} />}
          >
            Resulted {fmtClock(l.resultedAt)} · reference range {l.referenceRange}
            {l.priorValue !== undefined && l.priorCollectedAt && (
              <>
                {" "}· <strong>change vs prior sample:</strong> {fmtDeltaText(l.value, l.priorValue, l.unit)} over{" "}
                {fmtMinutes(minutesBetween(l.priorCollectedAt, l.collectedAt))} since the earlier draw
              </>
            )}
            . Nurse acknowledgement is being tracked on the shared record.
          </Alert>
        ))
      ) : (
        <Alert tone="ok" title="No results awaiting acknowledgement">
          New laboratory results that need nurse acknowledgement will appear here the moment the
          laboratory releases them on the simulated clock.
        </Alert>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <ObservationCard />
          <HandoffPanel contextLabel="shift change and the cardiology review" />
        </div>

        <div className="space-y-5">
          <IntakeCard />
          <InvestigationsCard />
        </div>
      </div>

      <Card>
        <CardHeader
          title="Shared clinical timeline"
          subtitle="Same timestamped record visible to every role — entries you record appear for the whole team instantly."
          icon={<FileText size={16} />}
          actions={<Badge tone="neutral">{timeline.length} events</Badge>}
        />
        <ClinicalTimeline events={timeline} maxHeight="22rem" />
      </Card>

      {acked.length > 0 && (
        <Card>
          <CardHeader
            title="Acknowledgement log"
            subtitle="Every acknowledgement is timestamped on the shared record."
            icon={<ListChecks size={16} />}
          />
          <div className="px-5 py-3">
            {acked.map((l) => (
              <ValueRow
                key={l.id}
                label={`${l.name} — ${l.value} ${l.unit} (resulted ${fmtClock(l.resultedAt)})`}
                value={
                  l.acknowledgedAt ? (
                    <span className="text-green-700">
                      ✓ {l.acknowledgedBy} · {fmtClock(l.acknowledgedAt)}
                    </span>
                  ) : (
                    "—"
                  )
                }
              />
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

function AckButton({ labId }: { labId: string }) {
  const acknowledgeLab = useAppStore((s) => s.acknowledgeLab);
  return (
    <Button variant="primary" size="sm" onClick={() => acknowledgeLab(labId)}>
      <BellRing size={13} /> Acknowledge result
    </Button>
  );
}

function fmtDeltaText(value: number, prior: number, unit: string): string {
  const d = Math.round(value - prior);
  const pct = prior !== 0 ? Math.round(((value - prior) / prior) * 100) : 0;
  return `+${d} ${unit} (+${pct}%)`;
}

/* ------------------------------- Intake ------------------------------- */

function IntakeCard() {
  const patient = useAppStore((s) => s.patient);

  return (
    <Card>
      <CardHeader
        title="Admission intake"
        subtitle="Completed at triage — read-only summary of the shared admission record."
        icon={<Stethoscope size={16} />}
        actions={<Badge tone="brand">intake complete</Badge>}
      />
      <div className="px-5 py-3">
        <ValueRow label="Presenting complaint" value={patient.presentingComplaint} />
        <ValueRow label="Admitted" value={fmtDayTime(patient.admittedAt)} />
        <ValueRow label="Allergies" value={patient.allergies.join(", ") || "None documented"} />
        <div className="py-3">
          <SectionLabel>Comorbidities</SectionLabel>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {patient.comorbidities.map((c) => (
              <Badge key={c.id} tone="watch">
                {c.label}
              </Badge>
            ))}
          </div>
        </div>
        <div className="py-1">
          <SectionLabel>Social history</SectionLabel>
          <ul className="mt-1.5 space-y-1">
            {patient.socialNotes.map((n) => (
              <li key={n} className="text-[13px] leading-relaxed text-ink-700">
                • {n}
              </li>
            ))}
          </ul>
        </div>
        <ValueRow
          label="Preferred language"
          value={
            patient.preferredLanguage.toUpperCase() +
            (patient.interpreterRequired ? " · interpreter arranged" : "")
          }
        />
      </div>
    </Card>
  );
}

/* --------------------------- Investigations --------------------------- */

function InvestigationsCard() {
  const investigations = useAppStore((s) => s.investigations);
  const simTime = useAppStore((s) => s.simTime);
  const completeInvestigation = useAppStore((s) => s.completeInvestigation);

  const statusChip = (status: string, dueAt?: number): { tone: "ok" | "watch" | "brand" | "neutral"; label: string } => {
    if (status === "completed") return { tone: "ok", label: "completed" };
    if (dueAt && simTime >= dueAt) return { tone: "watch", label: "due now" };
    if (status === "awaiting-sample") return { tone: "neutral", label: "awaiting analysis" };
    return { tone: "brand", label: "in progress" };
  };

  return (
    <Card>
      <CardHeader
        title="Outstanding investigations"
        subtitle="Orders tied to the simulated chest-pain pathway (simulated workflow)."
        icon={<ListChecks size={16} />}
      />
      <ul className="divide-y divide-slate-100">
        {investigations.map((i) => {
          const chip = statusChip(i.status, i.dueAt);
          const overdue = i.status !== "completed" && i.dueAt && simTime >= i.dueAt;
          return (
            <li key={i.id} className="flex items-start justify-between gap-3 px-5 py-3">
              <div className="min-w-0">
                <p className="text-[13px] font-medium text-ink-900">{i.name}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-ink-500">{i.detail}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <Badge tone={chip.tone}>{chip.label}</Badge>
                  {i.dueAt && i.status !== "completed" && (
                    <span className="text-[11px] tabular-nums text-ink-500">
                      due {fmtClock(i.dueAt)}
                    </span>
                  )}
                  {i.completedAt && (
                    <span className="text-[11px] tabular-nums text-green-700">
                      done {fmtClock(i.completedAt)} · {i.completedBy}
                    </span>
                  )}
                </div>
              </div>
              {i.status !== "completed" && (
                <Button size="sm" variant="secondary" onClick={() => completeInvestigation(i.id)}>
                  <PlusCircle size={12} /> Mark done
                </Button>
              )}
              {overdue && (
                <span className="self-center text-[11px] font-medium text-amber-600">follow up</span>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/* ---------------------------- Observation ---------------------------- */

function ObservationCard() {
  const addObservation = useAppStore((s) => s.addObservation);
  const vitals = useAppStore((s) => s.vitals);
  const simTime = useAppStore((s) => s.simTime);
  const last = vitals[vitals.length - 1];

  const [form, setForm] = useState<NewObservationInput>({
    systolic: 146,
    diastolic: 90,
    heartRate: 84,
    respiratoryRate: 16,
    oxygenSaturation: 97,
    temperature: 36.8,
    painScore: 4,
    note: "",
  });
  const [submitted, setSubmitted] = useState(false);

  const set = (patch: Partial<NewObservationInput>): void =>
    setForm((f) => ({ ...f, ...patch }));

  const submit = (): void => {
    addObservation(form);
    setSubmitted(true);
    window.setTimeout(() => setSubmitted(false), 2600);
  };

  const num = (label: string, key: keyof NewObservationInput, unit: string): React.ReactNode => (
    <label className="block">
      <span className="text-[11px] font-medium uppercase tracking-wide text-ink-500">{label}</span>
      <div className="mt-1 flex items-center rounded-lg border border-slate-200 bg-white focus-within:border-brand-400">
        <input
          type="number"
          value={form[key] as number}
          onChange={(e) => set({ [key]: Number(e.target.value) } as Partial<NewObservationInput>)}
          className="w-full bg-transparent px-2.5 py-1.5 text-sm tabular-nums text-ink-900 focus:outline-none"
        />
        <span className="pr-2.5 text-[11px] text-ink-500">{unit}</span>
      </div>
    </label>
  );

  return (
    <Card>
      <CardHeader
        title="Record clinical observation"
        subtitle={`Entries are timestamped on the shared record (currently ${fmtClock(simTime)} simulated) and visible to the whole team.`}
        icon={<ClipboardList size={16} />}
        actions={
          submitted ? (
            <Badge tone="ok">added to shared timeline ✓</Badge>
          ) : (
            <Badge tone="neutral">last round {last ? fmtClock(last.recordedAt) : "—"}</Badge>
          )
        }
      />
      <div className="px-5 py-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {num("BP systolic", "systolic", "mmHg")}
          {num("BP diastolic", "diastolic", "mmHg")}
          {num("Heart rate", "heartRate", "bpm")}
          {num("Resp. rate", "respiratoryRate", "/min")}
          {num("SpO₂", "oxygenSaturation", "%")}
          {num("Temp", "temperature", "°C")}
        </div>
        <div className="mt-4">
          <span className="text-[11px] font-medium uppercase tracking-wide text-ink-500">
            Pain score — {form.painScore}/10
          </span>
          <input
            type="range"
            min={0}
            max={10}
            value={form.painScore}
            onChange={(e) => set({ painScore: Number(e.target.value) })}
            className="mt-1.5 w-full accent-brand-600"
          />
        </div>
        <label className="mt-4 block">
          <span className="text-[11px] font-medium uppercase tracking-wide text-ink-500">
            Free-text note
          </span>
          <textarea
            value={form.note}
            onChange={(e) => set({ note: e.target.value })}
            rows={2}
            placeholder="e.g. patient reports pain easing; resting in bed…"
            className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-ink-900 placeholder:text-slate-400 focus:border-brand-400 focus:outline-none"
          />
        </label>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <Button variant="primary" onClick={submit}>
            <PlusCircle size={14} /> Add to shared record
          </Button>
          <DemoNote>
            Demo values pre-filled for speed — this form demonstrates the shared-state workflow, not
            clinical documentation.
          </DemoNote>
        </div>
        {last && (
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <StatTile label="Last BP" value={`${last.systolic}/${last.diastolic}`} unit="mmHg" />
            <StatTile label="Last HR" value={last.heartRate} unit="bpm" />
            <StatTile label="Last SpO₂" value={last.oxygenSaturation} unit="%" />
            <StatTile label="Last pain" value={`${last.painScore}/10`} tone={last.painScore >= 5 ? "watch" : "neutral"} />
          </div>
        )}
      </div>
    </Card>
  );
}
