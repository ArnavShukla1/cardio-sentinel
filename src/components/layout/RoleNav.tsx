/**
 * RoleNav — switch the active workspace. Switching role simulates signing in
 * as that team member; the shared patient record stays identical.
 */
import { Activity, HeartPulse, Pill, Stethoscope, User } from "lucide-react";
import type { RoleId } from "../../types/domain";
import { useAppStore } from "../../store/useAppStore";
import { ROLE_META, ROLE_ORDER } from "../../config/roles";

const ROLE_ICONS: Record<RoleId, React.ReactNode> = {
  nurse: <Stethoscope size={14} />,
  physician: <HeartPulse size={14} />,
  cardiologist: <Activity size={14} />,
  pharmacist: <Pill size={14} />,
  patient: <User size={14} />,
};

export function RoleNav() {
  const role = useAppStore((s) => s.role);
  const setRole = useAppStore((s) => s.setRole);
  const notifications = useAppStore((s) => s.notifications);

  return (
    <nav
      className="mx-auto w-full max-w-7xl px-4 pt-3 sm:px-6"
      aria-label="Switch care-team workspace"
    >
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {ROLE_ORDER.map((r) => {
          const meta = ROLE_META[r];
          const active = role === r;
          const newCount = notifications.filter(
            (n) => n.audience.includes(r) && !n.readBy.includes(r) && !n.dismissedBy.includes(r)
          ).length;
          return (
            <button
              key={r}
              type="button"
              onClick={() => setRole(r)}
              aria-current={active ? "page" : undefined}
              className={`flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition-colors ${
                active
                  ? `border-transparent shadow-sm ${meta.activeChip}`
                  : "border-slate-200 bg-white text-ink-500 hover:border-brand-300 hover:text-brand-700"
              }`}
            >
              {ROLE_ICONS[r]}
              {meta.label}
              {newCount > 0 && !active && (
                <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                  {newCount}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
