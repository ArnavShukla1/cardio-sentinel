/**
 * TopBar — product identity, demo-environment label, simulated clock and
 * simulation controls, notification center for the active role.
 */
import { useEffect, useRef, useState } from "react";
import {
  ChevronRight,
  Clock,
  FlaskConical,
  HeartPulse,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
} from "lucide-react";
import { useAppStore } from "../../store/useAppStore";
import { fmtDay, fmtClock } from "../../lib/format";
import { ROLE_META } from "../../config/roles";
import { Badge, Button, SimulatedBadge } from "../ui";
import { REPEAT_TROPONIN_RESULTED_AT, SIM_START } from "../../data/seed";

export function TopBar() {
  const role = useAppStore((s) => s.role);
  const simTime = useAppStore((s) => s.simTime);
  const playing = useAppStore((s) => s.playing);
  const advance = useAppStore((s) => s.advance);
  const advanceToNextEvent = useAppStore((s) => s.advanceToNextEvent);
  const togglePlay = useAppStore((s) => s.togglePlay);
  const resetSimulation = useAppStore((s) => s.resetSimulation);
  const tick = useAppStore((s) => s.tick);

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => tick(), 1000);
    return () => window.clearInterval(id);
  }, [playing, tick]);

  const atRepeatPending = simTime < REPEAT_TROPONIN_RESULTED_AT;

  return (
    <header className="border-b border-slate-200/80 bg-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3 sm:px-6">
        {/* identity */}
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm">
            <HeartPulse size={19} />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <p className="text-[15px] font-bold leading-none tracking-tight text-ink-900">
                CardioSentinel
              </p>
              <SimulatedBadge label="Demo environment" />
            </div>
            <p className="mt-1 text-[11px] leading-none text-ink-500">
              AI-powered cardiac care coordination
            </p>
          </div>
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-2">
          {/* simulated clock */}
          <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-surface-sunken px-3 py-1.5">
            <Clock size={14} className="text-slate-400" />
            <div className="leading-tight">
              <p className="text-sm font-semibold tabular-nums text-ink-900">
                {fmtDay(simTime)} · {fmtClock(simTime)}
              </p>
              <p className="text-[10px] text-ink-500">
                Simulated ward clock{playing && " · running"}
              </p>
            </div>
          </div>

          {/* simulation controls */}
          <div className="flex items-center gap-1.5">
            <Button size="sm" variant={playing ? "primary" : "secondary"} onClick={togglePlay}>
              {playing ? <Pause size={13} /> : <Play size={13} />}
              {playing ? "Pause" : "Play"}
            </Button>
            <Button size="sm" onClick={() => advance(30)}>
              +30m
            </Button>
            <Button size="sm" onClick={() => advance(60)}>
              +1h
            </Button>
            <Button size="sm" variant="primary" onClick={advanceToNextEvent}>
              <SkipForward size={13} />
              Next event
              {atRepeatPending && (
                <Badge tone="watch">
                  <FlaskConical size={10} /> 12:00
                </Badge>
              )}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={resetSimulation}
              title={simTime === SIM_START ? "Simulation is at its start" : "Reset simulation"}
              disabled={simTime === SIM_START}
            >
              <RotateCcw size={13} />
            </Button>
          </div>

          <NotificationCenter />
          <span className="hidden items-center gap-1.5 text-[11px] text-ink-500 md:flex">
            {ROLE_META[role].personName}
            <ChevronRight size={12} className="text-slate-300" />
            <span className="font-medium text-ink-700">{ROLE_META[role].label}</span>
          </span>
        </div>
      </div>
    </header>
  );
}

function NotificationCenter() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const role = useAppStore((s) => s.role);
  const notifications = useAppStore((s) => s.notifications);
  const dismissNotification = useAppStore((s) => s.dismissNotification);
  const markNotificationsRead = useAppStore((s) => s.markNotificationsRead);

  const mine = notifications.filter((n) => n.audience.includes(role));
  const unread = mine.filter((n) => !n.dismissedBy.includes(role));
  const count = mine.filter((n) => !n.readBy.includes(role) && !n.dismissedBy.includes(role)).length;

  useEffect(() => {
    if (!open) return;
    markNotificationsRead();
    const close = (e: MouseEvent): void => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open, markNotificationsRead]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-ink-500 transition-colors hover:border-brand-300 hover:text-brand-700"
        aria-label={`Notifications (${count} unread)`}
      >
        <FlaskConical size={16} />
        {count > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
            {count}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
          <p className="border-b border-slate-100 px-4 py-2.5 text-xs font-semibold text-ink-700">
            Notifications for {ROLE_META[role].personName}
          </p>
          <div className="max-h-72 overflow-y-auto">
            {unread.length === 0 && (
              <p className="px-4 py-6 text-center text-xs text-ink-500">Nothing new right now.</p>
            )}
            {unread.map((n) => (
              <div key={n.id} className="border-b border-slate-100 px-4 py-3 last:border-0">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[13px] font-semibold leading-snug text-ink-900">{n.title}</p>
                  <span
                    className={`mt-1 h-2 w-2 shrink-0 rounded-full ${
                      n.severity === "urgent" ? "bg-rose-500" : n.severity === "attention" ? "bg-amber-500" : "bg-brand-400"
                    }`}
                  />
                </div>
                <p className="mt-1 text-xs leading-relaxed text-ink-500">{n.body}</p>
                <div className="mt-1.5 flex items-center justify-between">
                  <span className="text-[10.5px] tabular-nums text-slate-400">{fmtClock(n.createdAt)}</span>
                  <button
                    type="button"
                    className="text-[11px] font-medium text-brand-600 hover:text-brand-800"
                    onClick={() => dismissNotification(n.id)}
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
