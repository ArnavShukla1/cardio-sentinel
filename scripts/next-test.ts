// Usage (model service running): npx tsx scripts/next-test.ts
// Suggested next test with projected probabilities for three hand-written records. DEV MODEL numbers until the export.
import { emptyFeatures, type Ecg, type PatientFeatures } from "@/shared/features";
import { latestH, nextTestFor } from "@/backend/model/nextTest";
import { predict } from "@/backend/model/predict";

const normalEcg: Ecg = { performed_h: 0.3, rhythm: "Normal sinus", st_segment: "Normal", t_wave: "Normal", q_wave: "Normal", affected_region: null, conduction_abnormality: null };
const base: PatientFeatures = {
  ...emptyFeatures(),
  age: 64,
  sex: "M",
  complaint_text: "shortness of breath and sweating while walking, with nausea. history of type 2 diabetes, hypertension.",
  admission_reasons: ["Shortness of breath", "Sweating"],
  comorbidities: ["Diabetes"],
  vitals: [{ type: "hr", value: 98, measured_h: 0 }, { type: "sbp", value: 148, measured_h: 0 }],
};
const cases: [string, PatientFeatures][] = [
  ["64M, troponin 185 at h0 only, ST/T changes", { ...base, labs: [{ test: "troponin", value: 185, collected_h: 0, available_h: 0.9 }], ecg: { ...normalEcg, t_wave: "Inverted", affected_region: "Lateral" } }],
  ["64M, two flat troponins (0.5 h, 3.5 h), normal ECG", { ...base, labs: [{ test: "troponin", value: 12, collected_h: 0.5, available_h: 1.4 }, { test: "troponin", value: 13, collected_h: 3.5, available_h: 4.4 }], ecg: normalEcg }],
  ["64M, troponin 40 at h0.5, no ECG", { ...base, labs: [{ test: "troponin", value: 40, collected_h: 0.5, available_h: 1.4 }], ecg: null }],
];
const pct = (p: number) => `${(p * 100).toFixed(1)}%`;

(async () => {
  for (const [name, r] of cases) {
    const now = await predict(r);
    const t = await nextTestFor(r);
    console.log(`${now.dev ? "[DEV MODEL] " : ""}${name} · hour ${latestH(r)} · now ${pct(now.probability)} (${now.tier})`);
    console.log(t ? `    next: ${t.test} · if high ${pct(t.ifHigh)} · if normal ${pct(t.ifNormal)}` : "    next: none (no pending test the model reads)");
  }
})();
