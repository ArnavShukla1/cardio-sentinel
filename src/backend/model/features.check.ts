// Run: npx tsx src/backend/model/features.check.ts
// Mr. Shah's note as the record extraction should produce, checked against values worked out by hand
// from the notebook's formulas. eGFR must land near the 34 printed in his note.
import assert from "node:assert/strict";
import { buildFeatures } from "./features";
import type { PatientRecord } from "@/shared/record";

const shah: PatientRecord = {
  age: 64,
  sex: "M",
  admission_reason_text: "Shortness of breath and diaphoresis",
  admission_reasons: ["Shortness of breath", "Sweating"],
  comorbidities: ["Diabetes", "Chronic kidney disease", "Peripheral vascular disease"],
  complaint_text:
    "64-year-old man with acute shortness of breath and profuse sweating, nausea and lightheadedness, increasing fatigue and exertional dyspnea. " +
    "History of type 2 diabetes, chronic kidney disease, hypertension, dyslipidemia, peripheral arterial disease, obesity. Former smoker, 30 pack-years. " +
    "Family history of myocardial infarction (father).",
  labs: [
    { test: "troponin", value: 185, hours: 0 },
    { test: "creatinine", value: 186, hours: 0 },
    { test: "glucose", value: 12.4, hours: 0 },
    { test: "haemoglobin", value: 118, hours: 0 },
    { test: "potassium", value: 4.8, hours: 0 },
    { test: "sodium", value: 136, hours: 0 },
    { test: "urea", value: 13.8, hours: 0 },
    { test: "wbc", value: 10.8, hours: 0 },
    { test: "troponin", value: 342, hours: 3 },
  ],
  vitals: [
    { type: "sbp", value: 148, hours: 0 },
    { type: "dbp", value: 92, hours: 0 },
    { type: "hr", value: 98, hours: 0 },
    { type: "respiratory_rate", value: 24, hours: 0 },
    { type: "temperature", value: 36.5, hours: 0 },
  ],
  imaging: [{ modality: "X-ray", hours: 0 }],
  ecg: { hours: 0, rhythm: "Normal sinus", st_segment: "Normal", t_wave: "Inverted", q_wave: "Pathological", affected_region: null, conduction_abnormality: null },
};

const close = (a: number | null, e: number, tol = 1e-6) => assert.ok(a !== null && Math.abs(a - e) <= tol, `${a} != ${e}`);
const f = buildFeatures(shah);

// Troponin: both results inside the 6 h window.
assert.equal(f.trop_first, 185);
assert.equal(f.trop_peak, 342);
assert.equal(f.trop_last, 342);
assert.equal(f.trop_n, 2);
assert.equal(f.trop_delta, 157);
close(f.trop_rel, 157 / 185);
close(f.trop_rate, 157 / 3);
close(f.trop_ratio, 342 / 34);
close(f.trop_log_ratio, Math.log(342 / 34));
assert.equal(f.trop_above_url, 1);
assert.equal(f.trop_udmi, 1);

// ECG one-hot and ischemic count (T inversion + pathological Q).
assert.equal(f.has_ecg, 1);
assert.equal(f.t_wave_Inverted, 1);
assert.equal(f.q_wave_Pathological, 1);
assert.equal(f.st_segment_Elevation, 0);
assert.equal(f.ischemic_count, 2);
close(f.ischemic_x_trop, 2 * Math.log(342 / 34));

// Text features: atypical presentation (no chest pain) in a diabetic.
assert.equal(f.sym_chest, 0);
assert.equal(f.sym_sweat, 1);
assert.equal(f.sym_atypical, 1);
assert.equal(f.dm_x_atypical, 1);
assert.equal(f.hx_family, 1);
assert.equal(f.hx_cad_ihd, 1); // "myocardial infarct" anywhere, family history included
assert.equal(f.hx_cad_personal, 0); // the family-history clause is stripped first
assert.equal(f.hx_family_cad, 0); // notebook quirk: its word list has heart/mi/cardiac/cad but not "myocardial infarction"
assert.equal(f.adm_Sweating, 1);
assert.equal(f.cm_Diabetes, 1);
assert.equal(f.n_comorb, 3);

// Kidney function, vitals, zero-filled categories, columns we never know.
close(f.egfr, 34, 1);
assert.equal(f.egfr_lt60, 1);
close(f.shock_index, 98 / 148);
assert.equal(f.v1_hr, 98);
assert.equal(f["img_X-ray"], 1);
assert.equal(f.img_CT, 0);
assert.equal(f.hosp, null);

// Time awareness: 2 h in, the repeat troponin (collected at 3 h) is not available yet.
const early = buildFeatures(shah, 2);
assert.equal(early.trop_n, 1);
assert.equal(early.trop_rate, null);
assert.equal(early.trop_udmi, null);

console.log("features.check ok");
