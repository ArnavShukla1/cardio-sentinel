/**
 * PatientBanner — identity strip shown above every role workspace. All roles
 * work from this same shared record.
 */
import { AlertTriangle, BedDouble, Fingerprint, Languages, MapPin } from "lucide-react";
import { useAppStore } from "../../store/useAppStore";
import { fmtDayTime } from "../../lib/format";
import { LANGUAGES } from "../../types/domain";
import { Badge, SimulatedBadge } from "../ui";

export function PatientBanner() {
  const patient = useAppStore((s) => s.patient);
  const lang = LANGUAGES.find((l) => l.code === patient.preferredLanguage) ?? LANGUAGES[0];

  return (
    <div className="mx-auto w-full max-w-7xl px-4 pt-4 sm:px-6">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-slate-200/80 bg-white px-4 py-3 shadow-card">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-base font-bold tracking-tight text-ink-900">{patient.name}</h1>
            <SimulatedBadge label="Synthetic demo patient" />
          </div>
          <p className="mt-0.5 text-xs text-ink-500">
            {patient.age}-year-old male · MRN {patient.mrn} · {patient.presentingComplaint}
          </p>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11.5px] text-ink-500">
          <span className="flex items-center gap-1">
            <MapPin size={12} className="text-slate-400" />
            {patient.ward}, {patient.bed}
          </span>
          <span className="flex items-center gap-1">
            <Fingerprint size={12} className="text-slate-400" />
            Admitted {fmtDayTime(patient.admittedAt)}
          </span>
          <span className="flex items-center gap-1">
            <AlertTriangle size={12} className="text-amber-500" />
            Allergies: {patient.allergies.join(", ") || "none documented"}
          </span>
          <span className="flex items-center gap-1">
            <Languages size={12} className="text-slate-400" />
            Language: {lang.label}
          </span>
          <Badge tone="watch">
            <BedDouble size={10} /> Shared record · all roles
          </Badge>
        </div>
      </div>
    </div>
  );
}
