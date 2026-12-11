import { LAB_UNITS, VITAL_UNITS, type PatientFeatures } from "@/shared/features";
import type { ClinicalUpdate, TimelineEvent } from "@/shared/types";

/**
 * The record the model scores: what was extracted from the note plus every result posted since.
 * Posted results live on the timeline, so re-extracting the note never loses them.
 */
export function withUpdates(record: PatientFeatures, events: TimelineEvent[]): PatientFeatures {
  const updates = events.flatMap((e) => (e.update ? [e.update] : []));
  return {
    ...record,
    labs: [...record.labs, ...updates.flatMap((u) => (u.kind === "lab" ? [u.lab] : []))],
    vitals: [...record.vitals, ...updates.flatMap((u) => (u.kind === "vital" ? [u.vital] : []))],
    imaging: [...record.imaging, ...updates.flatMap((u) => (u.kind === "imaging" ? [u.imaging] : []))],
    // The model reads the first ECG only (training kept one per encounter).
    ecg: record.ecg ?? updates.find((u) => u.kind === "ecg")?.ecg ?? null,
  };
}

/** Timeline label and value for a posted result, e.g. "Troponin" / "342 ng/L". */
export function describeUpdate(u: ClinicalUpdate): { label: string; value: string } {
  const unit = (s: string) => s.split(",").at(-1)!.split("(")[0].trim(); // "ng/L (high-sensitivity...)" -> "ng/L"
  const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
  switch (u.kind) {
    case "lab":
      return { label: cap(u.lab.test), value: `${u.lab.value} ${unit(LAB_UNITS[u.lab.test])}` };
    case "vital":
      return { label: cap(VITAL_UNITS[u.vital.type].split(",")[0]), value: `${u.vital.value} ${unit(VITAL_UNITS[u.vital.type])}` };
    case "ecg": {
      const e = u.ecg;
      const findings = [e.rhythm, e.st_segment && `ST ${e.st_segment}`, e.t_wave && `T wave ${e.t_wave}`, e.q_wave && `Q wave ${e.q_wave}`, e.affected_region, e.conduction_abnormality];
      return { label: "ECG", value: findings.filter(Boolean).join(", ") || "no findings recorded" };
    }
    case "imaging":
      return { label: "Imaging ordered", value: u.imaging.modality };
  }
}
