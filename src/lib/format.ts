/**
 * Formatting helpers for the simulated clock. All demo times render in UTC so
 * the synthetic "10 Dec 2026" day is deterministic on every machine.
 */
export const fmtClock = (ts: number): string =>
  new Date(ts).toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  });

export const fmtDay = (ts: number): string =>
  new Date(ts).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

export const fmtDayTime = (ts: number): string => `${fmtDay(ts)} · ${fmtClock(ts)}`;

/** Signed delta like "+157 ng/L (+85%)" */
export const fmtDelta = (value: number, prior: number, unit: string): string => {
  const d = Math.round(value - prior);
  const pct = prior !== 0 ? Math.round(((value - prior) / prior) * 100) : 0;
  return `+${d} ${unit} (+${pct}%)`;
};

/** Duration in sim time, e.g. "2h 30m" */
export const fmtMinutes = (minutes: number): string => {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
};

export const minutesBetween = (a: number, b: number): number =>
  Math.round(Math.abs(b - a) / 60_000);
