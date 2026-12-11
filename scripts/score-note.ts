// Usage (model service running): npx tsx --env-file=.env.local scripts/score-note.ts [data/notes/shah.txt]
// Note -> Cohere extraction -> model score at hour 2 and hour 6, with drivers.
import { readFileSync } from "node:fs";
import { extractFeatures } from "@/backend/extraction/extract";
import { predict } from "@/backend/model/predict";

const path = process.argv[2] ?? "data/notes/shah.txt";
(async () => {
  const t0 = Date.now();
  const { features, admissionReason } = await extractFeatures(readFileSync(path, "utf8"));
  console.log(`extracted in ${((Date.now() - t0) / 1000).toFixed(1)} s · reason: ${admissionReason}`);
  console.log(`  complaint_text: ${features.complaint_text}`);
  console.log(`  comorbidities: ${features.comorbidities.join(", ") || "none"} · admission: ${features.admission_reasons.join(", ")}`);
  console.log(`  troponin: ${features.labs.filter((l) => l.test === "troponin").map((l) => `${l.value}@${l.collected_h}h`).join(", ") || "none"}`);
  for (const h of [2, 6]) {
    const r = await predict(features, h);
    console.log(`${r.dev ? "[DEV MODEL] " : ""}hour ${h}: ${(r.probability * 100).toFixed(1)}% (${r.tier}) · missing: ${r.imputedFields.join(", ") || "nothing"}`);
    for (const d of r.topDrivers) console.log(`    ${d.shap > 0 ? "↑" : "↓"} ${d.feature}: ${d.value} (${d.shap > 0 ? "+" : ""}${d.shap.toFixed(2)})`);
  }
})();
