// Run: npx tsx src/backend/pipeline/updates.check.ts
import assert from "node:assert/strict";
import { emptyFeatures } from "@/shared/features";
import type { TimelineEvent } from "@/shared/types";
import { describeUpdate, withUpdates } from "./updates";

const note = {
  ...emptyFeatures(),
  labs: [{ test: "troponin" as const, value: 185, collected_h: 0, available_h: 1 }],
  ecg: { performed_h: 0, rhythm: "Normal sinus" as const, st_segment: null, t_wave: "Inverted" as const, q_wave: null, affected_region: null, conduction_abnormality: null },
};
const ev = (update: TimelineEvent["update"]): TimelineEvent => ({ id: "x", kind: update!.kind, label: "", value: "", availableAt: "", update });
const events = [
  ev({ kind: "lab", lab: { test: "troponin", value: 342, collected_h: 3, available_h: 4 } }),
  ev({ kind: "vital", vital: { type: "hr", value: 112, measured_h: 3 } }),
  ev({ kind: "ecg", ecg: { ...note.ecg, performed_h: 3, st_segment: "Elevation" } }),
  { id: "r", kind: "patient_report" as const, label: "Patient report", value: "chest tightness", availableAt: "" }, // no update: ignored
];

const r = withUpdates(note, events);
assert.deepEqual(r.labs.map((l) => l.value), [185, 342]); // repeat troponin added after the note's
assert.deepEqual(r.vitals.map((v) => v.value), [112]);
assert.equal(r.ecg?.st_segment, null); // first ECG (the note's) is the one the model reads
assert.equal(withUpdates({ ...note, ecg: null }, events).ecg?.st_segment, "Elevation"); // no ECG in the note: the posted one
assert.equal(note.labs.length, 1); // the note's record is not modified

assert.deepEqual(describeUpdate(events[0].update!), { label: "Troponin", value: "342 ng/L" });
assert.deepEqual(describeUpdate(events[1].update!), { label: "Heart rate", value: "112 beats/min" });
assert.equal(describeUpdate(events[2].update!).value, "Normal sinus, ST Elevation, T wave Inverted");
console.log("updates.check ok");
