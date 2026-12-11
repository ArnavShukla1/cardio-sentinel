// Run (no model service needed): npx tsx src/backend/model/nextTest.check.ts
import assert from "node:assert/strict";
import { emptyFeatures, type PatientFeatures } from "@/shared/features";
import { ALERT_THRESHOLD } from "@/shared/risk";
import { latestH, pick, scenarios } from "./nextTest";

const ecg = { performed_h: 0.3, rhythm: "Normal sinus", st_segment: "Normal", t_wave: "Normal", q_wave: "Normal", affected_region: null, conduction_abnormality: null } as const;
const trop = (value: number, collected_h: number | null) => ({ test: "troponin" as const, value, collected_h, available_h: collected_h == null ? null : collected_h + 0.9 });
const rec = (p: Partial<PatientFeatures>): PatientFeatures => ({ ...emptyFeatures(), age: 64, sex: "M", ...p });

// One troponin, no ECG: both candidates, troponin scenarios 2x vs normal, placed at now
const one = rec({ labs: [trop(185, 0.5)] });
assert.equal(latestH(one), 1.4);
const s = scenarios(one, 1.4);
assert.deepEqual(s.map((x) => x.test), ["Repeat troponin", "ECG"]);
assert.deepEqual(s[0].high.labs.at(-1), { test: "troponin", value: 370, collected_h: 1.4, available_h: 2.4 });
assert.equal(s[0].normal.labs.at(-1)!.value, 10);
assert.equal(s[0].normal.labs.length, 2);
assert.equal(one.labs.length, 1, "original record untouched");
assert.equal(s[1].high.ecg!.st_segment, "Depression");
assert.equal(s[1].normal.ecg!.st_segment, "Normal");

// No troponin yet: abnormal is clearly above the URL
assert.equal(scenarios(rec({ ecg }), 1)[0].test, "Troponin");
assert.equal(scenarios(rec({ ecg }), 1)[0].high.labs[0].value, 100);

// Two troponins 3 h apart with an ECG: nothing left that moves the score
assert.deepEqual(scenarios(rec({ labs: [trop(20, 0.5), trop(21, 3.5)], ecg }), 4.4), []);
// ...but if the last one is 3 h old, repeat it; unknown time counts as old
assert.equal(scenarios(rec({ labs: [trop(20, 0.5), trop(21, 1.5)], ecg }), 4.5).length, 1);
assert.equal(scenarios(rec({ labs: [trop(20, null), trop(21, null)], ecg }), 2).length, 1);
// Late in the window the result is placed at hour 5 (available at 6)
assert.equal(scenarios(rec({ ecg }), 5.8)[0].high.labs[0].available_h, 6);

// pick: straddling the alert threshold beats a wider spread that does not
const T = ALERT_THRESHOLD;
assert.equal(pick(["A", "B"], [0.9, 0.3, T + 0.01, T - 0.01])!.test, "B");
assert.equal(pick(["A", "B"], [0.9, 0.3, 0.5, 0.4])!.test, "A");
assert.deepEqual(pick(["A"], [0.2, 0.05]), { test: "A", ifHigh: 0.2, ifNormal: 0.05 });
assert.equal(pick([], []), null);
console.log("nextTest checks passed");
