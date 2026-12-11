"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  WARD_BEDS,
  acknowledgePatientAlerts,
  unackedAlerts,
  latestActivityIso,
  readLastSeen,
  usePatients,
  writeLastSeen,
} from "@/frontend/lib/api";
import { PasteNoteModal, UnitBoard } from "@/frontend/components/board/UnitBoard";
import { RiskQueue } from "@/frontend/components/queue/RiskQueue";
import { PatientDetail } from "@/frontend/components/detail/PatientDetail";

export function ClinicianWorkspace() {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pasteBed, setPasteBed] = useState<string | null>(null);
  const [lastSeen, setLastSeen] = useState<Record<string, string>>(() => readLastSeen());
  const [view, setView] = useState<"ward" | "queue">("ward");
  const { patients, error, refresh } = usePatients();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (pasteBed !== null) setPasteBed(null);
        else if (selectedId) setSelectedId(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pasteBed, selectedId]);

  const occupiedBeds = new Set(patients.map((p) => p.bed));
  const openBeds = WARD_BEDS.filter((b) => !occupiedBeds.has(b));
  const selected = selectedId ? patients.find((p) => p.id === selectedId) ?? null : null;

  function selectPatient(id: string | null) {
    setSelectedId(id);
    if (id) {
      const p = patients.find((x) => x.id === id);
      // Opening the patient counts as seeing their alerts (the alert itself went out as a text)
      const open = p ? unackedAlerts(p) : [];
      if (open.length) void acknowledgePatientAlerts(patients, open[0].id).then(() => refresh());
      const iso = (p && latestActivityIso(p)) ?? new Date().toISOString();
      const next = { ...lastSeen, [id]: iso };
      setLastSeen(next);
      writeLastSeen(next);
    }
  }

  return (
    <div className="grid h-screen grid-rows-[58px_1fr] bg-[#fcefea] text-[#241a17]">
      {/* Slim Top Bar */}
      <header className="flex items-center justify-between gap-4 border-b border-[#e8d6cf] bg-[#fffbf9] px-5">
        <div className="flex items-center gap-3">
          <span className="grid h-7 w-7 place-items-center rounded-md bg-[#3c241c] font-mono text-[11px] font-bold text-[#fffbf9]">
            OW
          </span>
          <span className="text-[15px] font-semibold text-[#241a17]">OneWard</span>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="inline-flex rounded-lg border border-[#e8d6cf] bg-[#f5e5df] p-0.5" role="group" aria-label="View">
            {(["ward", "queue"] as const).map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={view === v && !selected}
                onClick={() => {
                  setView(v);
                  selectPatient(null);
                }}
                className={`rounded-lg px-3 py-1.5 text-[11px] font-semibold transition ${
                  view === v && !selected ? "bg-[#fbdad0] text-[#3e1d13]" : "text-[#6b5852] hover:text-[#241a17]"
                }`}
              >
                {v === "ward" ? "Ward" : "Queue"}
              </button>
            ))}
          </div>
          {error && <span className="text-[11px] font-medium text-[#b42318]">{error}</span>}
          <Link
            href="/nurse"
            className="inline-flex h-10 items-center rounded-lg border border-[#dfcac2] bg-[#fffbf9] px-3.5 text-sm font-semibold text-[#3c241c] hover:bg-[#f5e5df]"
          >
            Nurse station
          </Link>
          {patients[0] && (
            <Link
              href={`/tablet/${encodeURIComponent(selected?.id ?? patients[0].id)}`}
              className="inline-flex h-9 items-center whitespace-nowrap rounded-lg border border-[#dfcac2] bg-[#fffbf9] px-3 text-[11px] font-semibold text-[#3c241c] transition hover:border-[#cbb0a6] hover:bg-[#fdf5f1] sm:h-10 sm:px-3.5 sm:text-sm"
            >
              Patient Tablet
            </Link>
          )}
          <button
            type="button"
            disabled={openBeds.length === 0}
            onClick={() => openBeds[0] && setPasteBed(openBeds[0])}
            className="h-9 whitespace-nowrap rounded-lg bg-[#8e4a36] px-3.5 text-[11px] font-semibold text-[#fffbf9] transition hover:bg-[#783c2a] disabled:opacity-45 sm:h-10 sm:px-4 sm:text-sm"
          >
            + Admit note
          </button>
        </div>
      </header>

      {/* One view at a time: the ward map or the queue, or a patient's detail when one is open */}
      <main className="@container min-h-0 min-w-0 overflow-hidden bg-[#fdf5f1]">
        {selected ? (
          <PatientDetail
            key={selected.id}
            patientId={selected.id}
            patient={selected}
            onBack={() => selectPatient(null)}
          />
        ) : view === "ward" ? (
          <section aria-label="Ward floorplan" className="h-full overflow-y-auto p-3 sm:p-4">
            <div className="mx-auto max-w-5xl">
              <UnitBoard
                patients={patients}
                selectedId={selectedId}
                lastSeen={lastSeen}
                onSelect={(id) => selectPatient(id)}
                onAdmitClick={(bed) => setPasteBed(bed)}
              />
            </div>
          </section>
        ) : (
          <RiskQueue
            patients={patients}
            lastSeen={lastSeen}
            onSelect={(id) => selectPatient(id)}
          />
        )}
      </main>

      {pasteBed !== null && openBeds.length > 0 && (
        <PasteNoteModal
          openBeds={openBeds}
          initialBed={pasteBed}
          onAdmitted={(p) => {
            void refresh();
            selectPatient(p.id);
          }}
          onClose={() => setPasteBed(null)}
        />
      )}

    </div>
  );
}
