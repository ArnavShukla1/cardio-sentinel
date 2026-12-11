// Run: npx tsx src/backend/extraction/extract.check.ts
import assert from "node:assert/strict";
import { validate } from "./extract";

// Bad scalars become null, bad list items are dropped, bad ECG fields become null, missing keys get defaults.
const out = validate({
  age: 250,
  sex: "M",
  complaint_text: "short of breath, denies chest pain",
  admission_reasons: ["Shortness of breath", "Alien abduction", "Shortness of breath"],
  comorbidities: ["Diabetes", "Chronic kidney disease"],
  labs: [
    { test: "troponin", value: 185, collected_h: 0.5, available_h: 1.3 },
    { test: "troponin", value: 342, collected_h: 3.2, available_h: null },
    { test: "troponin", value: "high", collected_h: 4, available_h: 5 },
    { test: "magic", value: 1, collected_h: null, available_h: null },
  ],
  vitals: [{ type: "hr", value: 98, measured_h: 0 }],
  ecg: { performed_h: 0.4, rhythm: "Normal sinus", st_segment: "Wobbly", t_wave: "Inverted", q_wave: null },
  admission_reason: "SOB",
});
assert.equal(out.age, null);
assert.equal(out.sex, "M");
assert.deepEqual(out.admission_reasons, ["Shortness of breath"]);
assert.deepEqual(out.labs.map((l) => l.value), [185, 342]);
assert.deepEqual(out.ecg, {
  performed_h: 0.4, rhythm: "Normal sinus", st_segment: null, t_wave: "Inverted", q_wave: null, affected_region: null, conduction_abnormality: null,
});
assert.deepEqual(out.imaging, []);
assert.equal(out.admission_reason, "SOB");
assert.deepEqual(validate({}).labs, []);
assert.equal(validate({ ecg: {} }).ecg, null);
console.log("extract.check ok");
