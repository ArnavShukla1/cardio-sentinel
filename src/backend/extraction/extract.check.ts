// Run: npx tsx src/backend/extraction/extract.check.ts
import assert from "node:assert/strict";
import { validate } from "./extract";

// Bad scalars -> null, bad rows and unknown categories dropped, bad ECG field -> null, good data kept.
const out = validate({
  age: 250,
  sex: "M",
  admission_reasons: ["Shortness of breath", "Not a category"],
  comorbidities: ["Diabetes"],
  complaint_text: "shortness of breath",
  labs: [
    { test: "troponin", value: 185, hours: 0 },
    { test: "troponin", value: "high", hours: 3 },
    { test: "lactate", value: 1.8, hours: 0 },
  ],
  vitals: [{ type: "hr", value: 98, hours: 0 }],
  ecg: { hours: 0, rhythm: "Normal sinus", t_wave: "Weird", q_wave: "Pathological" },
});
assert.equal(out.age, null);
assert.equal(out.sex, "M");
assert.deepEqual(out.admission_reasons, ["Shortness of breath"]);
assert.deepEqual(out.labs, [{ test: "troponin", value: 185, hours: 0 }]);
assert.deepEqual(out.imaging, []);
assert.equal(out.ecg?.rhythm, "Normal sinus");
assert.equal(out.ecg?.t_wave, null);
assert.equal(out.ecg?.st_segment, null);
assert.equal(validate({}).ecg, null);
console.log("extract.check ok");
