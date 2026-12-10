/**
 * The shared clinical timeline. Every role workspace renders this same
 * component from the same underlying store data.
 */
import { useMemo, useState } from "react";
import { CATEGORY_META, type TimelineCategory, type TimelineEvent } from "../../types/timeline";
import { fmtDay, fmtClock } from "../../lib/format";
import { Badge } from "../ui";

const ROLE_CHIP: Record<string, string> = {
  nurse: "bg-teal-50 text-teal-700",
  physician: "bg-brand-50 text-brand-700",
  cardiologist: "bg-rose-50 text-rose-700",
  pharmacist: "bg-amber-50 text-amber-700",
  patient: "bg-emerald-50 text-emerald-700",
  system: "bg-slate-100 text-slate-600",
  triage: "bg-slate-100 text-slate-600",
};

export function ClinicalTimeline({
  events,
  compact = false,
  showFilters = true,
  maxHeight = "26rem",
}: {
  events: TimelineEvent[];
  compact?: boolean;
  showFilters?: boolean;
  maxHeight?: string;
}) {
  const [filter, setFilter] = useState<TimelineCategory | "all">("all");

  const categories = useMemo(() => {
    const present = new Set<TimelineCategory>();
    events.forEach((e) => present.add(e.category));
    return Array.from(present);
  }, [events]);

  const sorted = useMemo(
    () =>
      [...events]
        .filter((e) => filter === "all" || e.category === filter)
        .sort((a, b) => b.at - a.at),
    [events, filter]
  );

  return (
    <div>
      {showFilters && (
        <div className="flex flex-wrap gap-1.5 border-b border-slate-200/70 px-5 py-2.5">
          <FilterChip active={filter === "all"} onClick={() => setFilter("all")}>
            All ({events.length})
          </FilterChip>
          {categories.map((c) => (
            <FilterChip key={c} active={filter === c} onClick={() => setFilter(c)}>
              {CATEGORY_META[c].label}
            </FilterChip>
          ))}
        </div>
      )}
      <ol
        className="relative space-y-0 overflow-y-auto px-5 py-4"
        style={{ maxHeight: compact ? "18rem" : maxHeight }}
      >
        {sorted.map((e, i) => {
          const meta = CATEGORY_META[e.category];
          return (
            <li key={e.id} className="relative flex gap-3.5 pb-5 last:pb-0">
              {/* rail */}
              <div className="flex w-14 shrink-0 flex-col items-center">
                <span
                  className={`z-10 mt-1 h-2.5 w-2.5 rounded-full ring-4 ring-white ${
                    e.isNew ? "animate-soft-pulse bg-amber-500" : meta.dot
                  }`}
                />
                {i < sorted.length - 1 && <span className="w-px flex-1 bg-slate-200" />}
              </div>
              {/* card */}
              <div className={`min-w-0 flex-1 ${e.isNew ? "animate-fade-up" : ""}`}>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-xs font-semibold tabular-nums text-ink-500">
                    {fmtClock(e.at)}
                  </span>
                  {e.isNew && <Badge tone="watch">New since last update</Badge>}
                </div>
                <p className="mt-0.5 text-sm font-medium leading-snug text-ink-900">{e.title}</p>
                {e.detail && (
                  <p className="mt-1 text-[13px] leading-relaxed text-ink-500">{e.detail}</p>
                )}
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10.5px] font-medium ${
                      ROLE_CHIP[e.sourceRole] ?? ROLE_CHIP.system
                    }`}
                  >
                    {e.sourceLabel}
                  </span>
                  <span
                    className={`rounded border px-1.5 py-0.5 text-[10.5px] font-medium ${meta.chip}`}
                  >
                    {meta.label}
                  </span>
                </div>
              </div>
            </li>
          );
        })}
        {sorted.length === 0 && (
          <li className="py-6 text-center text-sm text-ink-500">No events in this category yet.</li>
        )}
      </ol>
      {compact && sorted.length > 6 && (
        <p className="border-t border-slate-200/70 px-5 py-2 text-[11px] text-ink-500">
          Scroll within the panel to see older events · {fmtDay(sorted[sorted.length - 1].at)} →{" "}
          {fmtDay(sorted[0].at)}
        </p>
      )}
    </div>
  );
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
        active
          ? "border-brand-600 bg-brand-600 text-white"
          : "border-slate-200 bg-white text-ink-500 hover:border-brand-300 hover:text-brand-700"
      }`}
    >
      {children}
    </button>
  );
}
