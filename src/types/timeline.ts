import type { RoleId } from "./domain";

/**
 * The shared, timestamped clinical timeline.
 * Every role workspace renders the SAME underlying event stream.
 */
export type TimelineCategory =
  | "presentation"
  | "observation"
  | "lab"
  | "ecg"
  | "medication"
  | "referral"
  | "handoff"
  | "review"
  | "communication"
  | "prediction";

export interface TimelineEvent {
  id: string;
  at: number; // epoch ms (simulated clock)
  category: TimelineCategory;
  title: string;
  detail?: string;
  /** Which team member / system recorded it. */
  sourceLabel: string;
  sourceRole: RoleId | "system" | "triage";
  /** Lab / record this event points at, for cross-linking. */
  linkedId?: string;
  /** Marks events the user has not seen since the last advance (drives highlight). */
  isNew?: boolean;
}

export const CATEGORY_META: Record<
  TimelineCategory,
  { label: string; dot: string; chip: string }
> = {
  presentation: { label: "Presentation", dot: "bg-brand-600", chip: "bg-brand-50 text-brand-700 border-brand-200" },
  observation: { label: "Observation", dot: "bg-teal-600", chip: "bg-teal-50 text-teal-700 border-teal-200" },
  lab: { label: "Lab", dot: "bg-violet-600", chip: "bg-violet-50 text-violet-700 border-violet-200" },
  ecg: { label: "ECG", dot: "bg-rose-600", chip: "bg-rose-50 text-rose-700 border-rose-200" },
  medication: { label: "Medication", dot: "bg-amber-600", chip: "bg-amber-50 text-amber-700 border-amber-200" },
  referral: { label: "Referral", dot: "bg-fuchsia-600", chip: "bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200" },
  handoff: { label: "Handoff", dot: "bg-indigo-600", chip: "bg-indigo-50 text-indigo-700 border-indigo-200" },
  review: { label: "Review", dot: "bg-sky-600", chip: "bg-sky-50 text-sky-700 border-sky-200" },
  communication: { label: "Communication", dot: "bg-slate-500", chip: "bg-slate-100 text-slate-600 border-slate-300" },
  prediction: { label: "Prediction", dot: "bg-cyan-600", chip: "bg-cyan-50 text-cyan-700 border-cyan-200" },
};
