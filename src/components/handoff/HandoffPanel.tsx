/**
 * HandoffPanel — AI-drafted SBAR handoff with explicit clinician approval
 * gate. Only physician/cardiologist roles can approve; until approval the
 * draft is NOT shared to the care-team timeline.
 */
import { ClipboardCheck, Lock, ShieldCheck, Sparkles } from "lucide-react";
import { useAppStore } from "../../store/useAppStore";
import { fmtClock } from "../../lib/format";
import { ROLE_META } from "../../config/roles";
import { AiDraftNote, Badge, Button, Card, CardHeader, DemoNote, SectionLabel, SkeletonLines } from "../ui";

export function HandoffPanel({ contextLabel }: { contextLabel: string }) {
  const role = useAppStore((s) => s.role);
  const handoffs = useAppStore((s) => s.handoffs);
  const generating = useAppStore((s) => s.generatingHandoff);
  const generateHandoff = useAppStore((s) => s.generateHandoff);
  const approveHandoff = useAppStore((s) => s.approveHandoff);

  const canApprove = role === "physician" || role === "cardiologist";

  return (
    <Card>
      <CardHeader
        title="AI clinical handoff (SBAR)"
        subtitle={`Structured Situation · Background · Assessment · Recommendation draft for ${contextLabel}. Drafts require clinician approval before sharing.`}
        icon={<ClipboardCheck size={16} />}
        actions={
          <Button variant="primary" size="sm" disabled={generating} onClick={() => void generateHandoff()}>
            <Sparkles size={13} />
            {generating ? "Generating…" : "Generate SBAR draft"}
          </Button>
        }
      />
      <div className="space-y-4 px-5 py-4">
        {generating && (
          <div className="rounded-lg border border-indigo-100 bg-indigo-50/40 px-4 py-3">
            <p className="mb-2 text-xs font-medium text-indigo-700">
              Simulated Cohere-powered generation in progress…
            </p>
            <SkeletonLines lines={4} />
          </div>
        )}

        {!generating && handoffs.length === 0 && (
          <DemoNote>
            No handoff drafted yet. Generate a draft to see the structured SBAR assembled from the
            shared patient record — then approve it as a clinician to share it to the team timeline.
          </DemoNote>
        )}

        {handoffs.length > 0 &&
          [...handoffs].reverse().map((h) => (
            <article
              key={h.id}
              className={`rounded-xl border px-4 py-3.5 ${
                h.status === "approved" ? "border-green-200 bg-green-50/40" : "border-slate-200 bg-white"
              }`}
            >
              <div className="mb-3 flex flex-wrap items-center gap-2">
                {h.status === "approved" ? (
                  <Badge tone="ok">
                    <ShieldCheck size={11} /> Approved & shared to care team
                  </Badge>
                ) : (
                  <Badge tone="watch">
                    <Lock size={11} /> Pending clinician approval — not yet shared
                  </Badge>
                )}
                <span className="text-[11px] text-ink-500">
                  Drafted {fmtClock(h.draft.generatedAt)} for {h.requestedBy} · Simulated AI output
                </span>
              </div>
              <dl className="space-y-2.5">
                <SbarRow letter="S" label="Situation" text={h.draft.situation} />
                <SbarRow letter="B" label="Background" text={h.draft.background} />
                <SbarRow letter="A" label="Assessment" text={h.draft.assessment} />
                <SbarRow letter="R" label="Recommendation" text={h.draft.recommendation} />
              </dl>
              <div className="mt-3 border-t border-slate-100 pt-3">
                {h.status === "approved" ? (
                  <p className="text-xs font-medium text-green-700">
                    Approved by {h.approvedBy} at {h.approvedAt ? fmtClock(h.approvedAt) : ""} — visible
                    to the whole care team on the shared timeline.
                  </p>
                ) : canApprove ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button variant="success" size="sm" onClick={() => approveHandoff(h.id)}>
                      <ShieldCheck size={13} /> Approve & share to care team
                    </Button>
                    <span className="text-[11px] text-ink-500">
                      As {ROLE_META[role].personName} you are authorising this handoff.
                    </span>
                  </div>
                ) : (
                  <p className="flex items-center gap-1.5 text-xs text-ink-500">
                    <Lock size={12} className="text-amber-500" />
                    Approval is reserved for the physician or cardiologist — switch role to approve.
                  </p>
                )}
              </div>
            </article>
          ))}

        <AiDraftNote />
      </div>
    </Card>
  );
}

function SbarRow({ letter, label, text }: { letter: string; label: string; text: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-indigo-50 text-xs font-bold text-indigo-700">
        {letter}
      </span>
      <div>
        <SectionLabel>{label}</SectionLabel>
        <p className="mt-0.5 text-[13px] leading-relaxed text-ink-700">{text}</p>
      </div>
    </div>
  );
}
