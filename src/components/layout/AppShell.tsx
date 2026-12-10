/**
 * AppShell — composes the persistent chrome (top bar, patient banner, role
 * navigation, footer) around the active role workspace.
 */
import type { ReactNode } from "react";
import { TopBar } from "./TopBar";
import { PatientBanner } from "./PatientBanner";
import { RoleNav } from "./RoleNav";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-surface-page text-ink-900">
      <TopBar />
      <PatientBanner />
      <RoleNav />
      <main className="mx-auto w-full max-w-7xl px-4 py-5 sm:px-6">{children}</main>
      <footer className="border-t border-slate-200/70 bg-white/60">
        <p className="mx-auto max-w-7xl px-4 py-4 text-[11px] leading-relaxed text-ink-500 sm:px-6">
          CardioSentinel demonstration environment · Synthetic patient (Mr. Ashok Shah) · All
          laboratory values, model outputs and AI-generated text are simulated for product
          demonstration · Not a medical device and not for clinical use · Every clinical action shown
          remains subject to approval by a qualified healthcare professional.
        </p>
      </footer>
    </div>
  );
}
