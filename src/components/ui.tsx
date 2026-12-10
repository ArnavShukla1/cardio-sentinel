/**
 * CardioSentinel UI primitives — the shared design system.
 * Premium, calm, healthcare-grade: white surfaces, soft borders, restrained
 * color, tabular numerals, generous spacing.
 */
import type { ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Info, Sparkles } from "lucide-react";

/* ---------------------------------- Button --------------------------------- */

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "success";

export function Button({
  children,
  variant = "secondary",
  size = "md",
  disabled,
  onClick,
  className = "",
  title,
}: {
  children: ReactNode;
  variant?: ButtonVariant;
  size?: "sm" | "md";
  disabled?: boolean;
  onClick?: () => void;
  className?: string;
  title?: string;
}) {
  const variants: Record<ButtonVariant, string> = {
    primary: "bg-brand-600 text-white hover:bg-brand-700 border-transparent shadow-sm",
    secondary:
      "bg-white text-ink-700 border-slate-300 hover:border-brand-400 hover:text-brand-700 shadow-sm",
    ghost: "bg-transparent text-ink-500 border-transparent hover:bg-slate-100 hover:text-ink-700",
    danger: "bg-white text-severity-critical border-rose-200 hover:bg-rose-50 shadow-sm",
    success: "bg-severity-ok text-white border-transparent hover:bg-green-800 shadow-sm",
  };
  const sizes = { sm: "px-2.5 py-1.5 text-xs", md: "px-3.5 py-2 text-sm" };
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      title={title}
      className={`inline-flex items-center gap-1.5 rounded-lg border font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]} ${sizes[size]} ${className}`}
    >
      {children}
    </button>
  );
}

/* ----------------------------------- Card ---------------------------------- */

export function Card({
  children,
  className = "",
  highlight,
}: {
  children: ReactNode;
  className?: string;
  /** Amber ring used for newly-changed values (e.g. the repeat troponin). */
  highlight?: boolean;
}) {
  return (
    <section
      className={`rounded-xl border bg-white shadow-card ${
        highlight ? "border-amber-300 ring-2 ring-amber-200/70" : "border-slate-200/80"
      } ${className}`}
    >
      {children}
    </section>
  );
}

export function CardHeader({
  title,
  subtitle,
  icon,
  actions,
}: {
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200/70 px-5 py-3.5">
      <div className="flex items-start gap-2.5">
        {icon && <span className="mt-0.5 text-slate-400">{icon}</span>}
        <div>
          <h2 className="text-[15px] font-semibold tracking-tight text-ink-900">{title}</h2>
          {subtitle && <p className="mt-0.5 text-xs leading-relaxed text-ink-500">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </header>
  );
}

/* ---------------------------------- Badges ---------------------------------- */

type BadgeTone = "neutral" | "brand" | "ok" | "watch" | "critical" | "violet" | "indigo";

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: BadgeTone }) {
  const tones: Record<BadgeTone, string> = {
    neutral: "bg-slate-100 text-slate-600 border-slate-200",
    brand: "bg-brand-50 text-brand-700 border-brand-200",
    ok: "bg-green-50 text-green-700 border-green-200",
    watch: "bg-amber-50 text-amber-700 border-amber-200",
    critical: "bg-rose-50 text-rose-700 border-rose-200",
    violet: "bg-violet-50 text-violet-700 border-violet-200",
    indigo: "bg-indigo-50 text-indigo-700 border-indigo-200",
  };
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

/** The recurring marker for everything synthetic in this demo. */
export function SimulatedBadge({ label = "Simulated" }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-dashed border-slate-300 bg-slate-50 px-2 py-0.5 text-[11px] font-medium tracking-wide text-ink-500">
      {label}
    </span>
  );
}

/** Standard footer note for simulated-AI content. */
export function AiDraftNote({ short = false }: { short?: boolean }) {
  return (
    <p className="flex items-start gap-1.5 rounded-lg bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-ink-500">
      <Sparkles size={13} className="mt-0.5 shrink-0 text-indigo-400" />
      {short ? (
        <span>
          Simulated AI draft — requires clinician approval before it is shared. Not clinical advice.
        </span>
      ) : (
        <span>
          Simulated AI output for demonstration — not clinical advice. In production this content is
          generated by Cohere-powered clinical intelligence and always requires review and approval by
          a healthcare professional.
        </span>
      )}
    </p>
  );
}

/* ---------------------------------- Alert ----------------------------------- */

export function Alert({
  tone = "info",
  title,
  children,
  actions,
}: {
  tone?: "info" | "watch" | "urgent" | "ok";
  title: string;
  children?: ReactNode;
  actions?: ReactNode;
}) {
  const map = {
    info: { cls: "border-brand-200 bg-brand-50/60 text-brand-900", icon: <Info size={15} /> },
    watch: { cls: "border-amber-200 bg-amber-50/70 text-amber-900", icon: <AlertTriangle size={15} /> },
    urgent: { cls: "border-rose-200 bg-rose-50/70 text-rose-900", icon: <AlertTriangle size={15} /> },
    ok: { cls: "border-green-200 bg-green-50/60 text-green-900", icon: <CheckCircle2 size={15} /> },
  } as const;
  const m = map[tone];
  return (
    <div className={`flex flex-wrap items-start gap-3 rounded-xl border px-4 py-3 ${m.cls}`}>
      <span className="mt-0.5">{m.icon}</span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{title}</p>
        {children && <div className="mt-0.5 text-[13px] leading-relaxed opacity-90">{children}</div>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

/* --------------------------------- Data bits -------------------------------- */

export function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-500">{children}</p>
  );
}

export function ValueRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-slate-100 py-2 last:border-0">
      <span className="text-[13px] text-ink-500">{label}</span>
      <span className="text-right text-[13px] font-medium tabular-nums text-ink-900">{value}</span>
    </div>
  );
}

export function StatTile({
  label,
  value,
  unit,
  tone = "neutral",
}: {
  label: string;
  value: string | number;
  unit?: string;
  tone?: "neutral" | "watch" | "critical" | "ok";
}) {
  const tones = {
    neutral: "text-ink-900",
    watch: "text-amber-700",
    critical: "text-severity-critical",
    ok: "text-severity-ok",
  } as const;
  return (
    <div className="rounded-lg border border-slate-200/80 bg-surface-sunken px-3.5 py-3">
      <p className="text-[11px] font-medium uppercase tracking-wide text-ink-500">{label}</p>
      <p className={`mt-1 text-xl font-semibold tabular-nums tracking-tight ${tones[tone]}`}>
        {value}
        {unit && <span className="ml-1 text-xs font-medium text-ink-500">{unit}</span>}
      </p>
    </div>
  );
}

/* --------------------------------- Loading ---------------------------------- */

export function SkeletonLines({ lines = 3 }: { lines?: number }) {
  return (
    <div className="space-y-2.5 py-1" aria-label="Simulated AI generation in progress">
      {Array.from({ length: lines }).map((_, i) => (
        <div
          key={i}
          className="h-3.5 rounded bg-slate-100 animate-shimmer"
          style={{
            width: `${100 - i * 12}%`,
            background:
              "linear-gradient(90deg, #F1F5F9 25%, #E8EDF3 50%, #F1F5F9 75%)",
            backgroundSize: "400px 100%",
          }}
        />
      ))}
    </div>
  );
}

/* --------------------------------- Demo note -------------------------------- */

export function DemoNote({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-lg border border-dashed border-slate-300 bg-slate-50/80 px-3 py-2 text-[11px] leading-relaxed text-ink-500">
      {children}
    </p>
  );
}
