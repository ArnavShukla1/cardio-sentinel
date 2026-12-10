/** Role routing — every workspace renders from the same shared store. */
import { useState } from "react";
import { X } from "lucide-react";
import type { RoleId } from "./types/domain";
import { useAppStore } from "./store/useAppStore";
import { AppShell } from "./components/layout/AppShell";
import { NurseWorkspace } from "./roles/nurse/NurseWorkspace";
import { PhysicianWorkspace } from "./roles/physician/PhysicianWorkspace";
import { CardiologistWorkspace } from "./roles/cardiologist/CardiologistWorkspace";
import { PharmacistWorkspace } from "./roles/pharmacist/PharmacistWorkspace";
import { PatientWorkspace } from "./roles/patient/PatientWorkspace";

const WORKSPACES: Record<RoleId, () => JSX.Element> = {
  nurse: NurseWorkspace,
  physician: PhysicianWorkspace,
  cardiologist: CardiologistWorkspace,
  pharmacist: PharmacistWorkspace,
  patient: PatientWorkspace,
};

export default function App() {
  const role = useAppStore((s) => s.role);
  const Workspace = WORKSPACES[role];
  const [showGuide, setShowGuide] = useState(true);

  return (
    <AppShell>
      {showGuide && (
        <div className="mb-5 flex flex-wrap items-start gap-3 rounded-xl border border-brand-200 bg-brand-50/70 px-4 py-3.5">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-brand-900">How to explore this demo</p>
            <ol className="mt-1.5 list-decimal space-y-0.5 pl-5 text-[13px] leading-relaxed text-brand-900/80">
              <li>
                You are signed in as the ward nurse. Press <strong>Next event</strong> (or{" "}
                <strong>Play</strong>) to advance the simulated clock to <strong>12:00</strong>,
                when Mr. Shah's repeat troponin (342 ng/L, up from 185 ng/L) is released by the
                laboratory.
              </li>
              <li>
                Acknowledge the result as the nurse, then switch roles — the same event reaches the
                physician, cardiologist, pharmacist and patient in role-specific form, on one shared
                record.
              </li>
              <li>
                Try the AI handoff (SBAR) and referral summary — every AI draft requires clinician
                approval before it is shared.
              </li>
            </ol>
          </div>
          <button
            type="button"
            onClick={() => setShowGuide(false)}
            className="rounded-lg p-1 text-brand-700/70 hover:bg-brand-100 hover:text-brand-900"
            aria-label="Dismiss demo guide"
          >
            <X size={16} />
          </button>
        </div>
      )}
      <div key={role} className="animate-fade-up">
        <Workspace />
      </div>
    </AppShell>
  );
}
