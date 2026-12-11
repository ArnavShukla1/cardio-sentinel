// Run with the model service up (npm run model): npx tsx src/backend/model/predict.check.ts
import assert from "node:assert/strict";
import { emptyFeatures, type PatientFeatures } from "@/shared/features";
import { predict, predictMany, predictWith } from "./predict";

const shah: PatientFeatures = {
  ...emptyFeatures(),
  age: 64,
  sex: "M",
  complaint_text: "acute shortness of breath and profuse sweating while walking, with nausea and lightheadedness.  history of type 2 diabetes, chronic kidney disease, hypertension, dyslipidemia. former smoker. family history: father died of myocardial infarction.",
  admission_reasons: ["Shortness of breath", "Sweating"],
  comorbidities: ["Diabetes", "Chronic kidney disease", "Peripheral vascular disease"],
  labs: [
    { test: "troponin", value: 185, collected_h: 0.5, available_h: 1.4 },
    { test: "troponin", value: 342, collected_h: 3.5, available_h: 4.4 },
    { test: "creatinine", value: 172, collected_h: 0.5, available_h: 1.4 },
  ],
  vitals: [
    { type: "hr", value: 98, measured_h: 0 },
    { type: "sbp", value: 148, measured_h: 0 },
    { type: "dbp", value: 92, measured_h: 0 },
    { type: "respiratory_rate", value: 24, measured_h: 0 },
  ],
  ecg: { performed_h: 0.3, rhythm: "Sinus tachycardia", st_segment: "Normal", t_wave: "Inverted", q_wave: "Normal", affected_region: "Lateral", conduction_abnormality: null },
  imaging: [{ ordered_h: 1, modality: "X-ray" }],
};

(async () => {
  const r = await predict(shah);
  assert.ok(r.probability > 0 && r.probability < 1);
  assert.ok(["low", "elevated", "high"].includes(r.tier));
  assert.ok(r.topDrivers.length > 0 && r.topDrivers.length <= 6);
  assert.ok(r.topDrivers.some((d) => d.feature === "Troponin"));
  assert.ok(!r.topDrivers.some((d) => d.feature === "Chest pain or pressure"), "no chest pain in this note");

  // Time awareness: at hour 2 the repeat troponin is not back yet, so the score differs
  const early = await predict(shah, 2);
  assert.notEqual(early.probability, r.probability);
  // ...and the drivers at hour 2 must not show the repeat value that is not back yet
  const earlyTrop = early.topDrivers.find((d) => d.feature === "Troponin");
  assert.ok(earlyTrop && !String(earlyTrop.value).includes("342"), `hour-2 driver leaked a future value: ${earlyTrop?.value}`);
  assert.ok((await predict(shah, 1)).imputedFields.includes("troponin"), "no troponin result back at hour 1");

  // Empty record still scores (everything imputed)
  const empty = await predict(emptyFeatures());
  assert.ok(empty.imputedFields.includes("troponin") && empty.imputedFields.includes("ecg"));

  // What-ifs: a normal repeat troponin vs a high one
  const [ifNormal, ifHigh] = await predictMany([
    { ...shah, labs: [shah.labs[0], { test: "troponin", value: 180, collected_h: 3.5, available_h: 4.4 }, shah.labs[2]] },
    { ...shah, labs: [shah.labs[0], { test: "troponin", value: 2500, collected_h: 3.5, available_h: 4.4 }, shah.labs[2]] },
  ]);
  assert.ok(ifHigh > ifNormal, "a higher repeat troponin should raise risk");
  assert.equal((await predictWith(shah, {})).probability, r.probability);

  const pct = (p: number) => `${(p * 100).toFixed(1)}%`;
  console.log(`${r.dev ? "[DEV MODEL, made-up numbers] " : ""}Mr. Shah: ${pct(r.probability)} (${r.tier}) | at hour 2: ${pct(early.probability)} | if repeat normal ${pct(ifNormal)} vs high ${pct(ifHigh)}`);
  for (const d of r.topDrivers) console.log(`  ${d.shap > 0 ? "↑" : "↓"} ${d.feature}: ${d.value} (${d.shap > 0 ? "+" : ""}${d.shap.toFixed(2)})`);
  console.log("predict.check ok");
})();
