/**
 * PATIENT WORKSPACE — Mr. Ashok Shah (synthetic demo record)
 * Plain-language explanation of what is happening, with optional language
 * selection. Content is simulated and reviewed by the care team in production.
 */
import { useEffect } from "react";
import { Languages, MessageSquareHeart, RefreshCw, Users } from "lucide-react";
import { useAppStore } from "../../store/useAppStore";
import { LANGUAGES } from "../../types/domain";
import { fmtClock } from "../../lib/format";
import { ROLE_META, ROLE_ORDER } from "../../config/roles";
import {
  Badge,
  Card,
  CardHeader,
  DemoNote,
  SectionLabel,
  SimulatedBadge,
  SkeletonLines,
} from "../../components/ui";

export function PatientWorkspace() {
  const language = useAppStore((s) => s.language);
  const setLanguage = useAppStore((s) => s.setLanguage);
  const plainBlocks = useAppStore((s) => s.plainBlocks);
  const generatingPlain = useAppStore((s) => s.generatingPlain);
  const ensurePlainLanguage = useAppStore((s) => s.ensurePlainLanguage);
  const notifications = useAppStore((s) => s.notifications);
  const dismissNotification = useAppStore((s) => s.dismissNotification);

  useEffect(() => {
    void ensurePlainLanguage();
  }, [ensurePlainLanguage]);

  const myUpdates = notifications.filter(
    (n) => n.audience.includes("patient") && !n.dismissedBy.includes("patient")
  );

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Card>
        <CardHeader
          title="Your hospital stay — explained in plain language"
          subtitle="Prepared from your shared care record. Your team reviews this content before you see it in production."
          icon={<MessageSquareHeart size={16} />}
          actions={<SimulatedBadge label="Demo content" />}
        />
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Languages size={15} className="text-slate-400" />
            <SectionLabel>Language</SectionLabel>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {LANGUAGES.map((l) => (
              <button
                key={l.code}
                type="button"
                onClick={() => setLanguage(l.code)}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  language === l.code
                    ? "border-emerald-600 bg-emerald-600 text-white"
                    : "border-slate-200 bg-white text-ink-500 hover:border-emerald-300 hover:text-emerald-700"
                }`}
                aria-pressed={language === l.code}
              >
                {l.label}
                <span className="ml-1.5 text-[10px] opacity-70">{l.englishLabel}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-4 px-5 py-5">
          {generatingPlain && plainBlocks.length === 0 && <SkeletonLines lines={6} />}
          {plainBlocks.map((b) => (
            <article
              key={b.id}
              className={`rounded-xl border px-4 py-4 ${
                b.isNew
                  ? "animate-fade-up border-emerald-300 bg-emerald-50/50 ring-2 ring-emerald-200/60"
                  : "border-slate-200/80 bg-surface-sunken"
              }`}
            >
              <div className="mb-1.5 flex flex-wrap items-center gap-2">
                <h3 className="text-[15px] font-semibold tracking-tight text-ink-900">
                  {b.heading}
                </h3>
                {b.isNew && <Badge tone="ok">new update</Badge>}
              </div>
              {b.body.map((p, i) => (
                <p key={i} className="mt-1.5 text-[14px] leading-relaxed text-ink-700">
                  {p}
                </p>
              ))}
            </article>
          ))}
          {generatingPlain && plainBlocks.length > 0 && (
            <p className="flex items-center gap-2 text-xs text-ink-500">
              <RefreshCw size={13} className="animate-spin" /> Updating your explanation…
            </p>
          )}
        </div>
      </Card>

      {myUpdates.length > 0 && (
        <Card>
          <CardHeader
            title="Updates from your care team"
            subtitle="Shared with you at the same moment the team receives them."
            icon={<MessageSquareHeart size={16} />}
          />
          <ul className="divide-y divide-slate-100">
            {myUpdates.map((n) => (
              <li key={n.id} className="flex items-start justify-between gap-3 px-5 py-3">
                <div>
                  <p className="text-[13px] font-medium leading-snug text-ink-900">{n.title}</p>
                  <p className="mt-0.5 text-[13px] leading-relaxed text-ink-500">{n.body}</p>
                  <p className="mt-1 text-[11px] tabular-nums text-slate-400">
                    {fmtClock(n.createdAt)} · simulated clock
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => dismissNotification(n.id)}
                  className="shrink-0 text-[11px] font-medium text-emerald-600 hover:text-emerald-800"
                >
                  Got it
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card>
        <CardHeader
          title="Your care team"
          subtitle="Everyone listed works from the same up-to-date record about your care."
          icon={<Users size={16} />}
        />
        <ul className="grid gap-2.5 px-5 py-4 sm:grid-cols-2">
          {ROLE_ORDER.filter((r) => r !== "patient").map((r) => (
            <li
              key={r}
              className={`flex items-center gap-3 rounded-lg border border-slate-200/80 bg-surface-sunken px-3 py-2.5 ring-1 ${ROLE_META[r].avatar}`}
            >
              <div>
                <p className="text-[13px] font-semibold text-ink-900">{ROLE_META[r].personName}</p>
                <p className="text-[11px] text-ink-500">{ROLE_META[r].personTitle}</p>
              </div>
            </li>
          ))}
        </ul>
        <div className="px-5 pb-4">
          <DemoNote>
            This patient view is part of a product demonstration. All names, results and messages are
            simulated; no real patient data is used anywhere.
          </DemoNote>
        </div>
      </Card>
    </div>
  );
}
