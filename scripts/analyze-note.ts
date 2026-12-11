// Usage: npx tsx --env-file=.env.local scripts/analyze-note.ts [data/notes/shah.txt]
// Runs the reasoning sections on a note without admitting anyone. The model result is a stub with
// drivers matching the Shah note until the real model returns SHAP drivers.
import { readFileSync } from "node:fs";
import type { CitedText, Patient } from "@/shared/types";
import { extractFeatures } from "@/backend/extraction/extract";
import { analyze } from "@/backend/rag/analyze";

async function main() {
  const note = readFileSync(process.argv[2] ?? "data/notes/shah.txt", "utf8");
  const { features, admissionReason } = await extractFeatures(note);
  const patient: Patient = {
    id: "demo",
    bed: "demo",
    age: features.age,
    sex: features.sex,
    admissionReason: admissionReason ?? "",
    note,
    features,
    events: [],
    reports: [],
    riskHistory: [],
    model: {
      probability: 0.62,
      imputedFields: [],
      topDrivers: [
        { feature: "Troponin", value: "185 → 342 ng/L over 3 h", shap: 1.1 },
        { feature: "ECG", value: "T-wave Inverted, Q-wave Pathological", shap: 0.6 },
        { feature: "ECG ST segment", value: "Normal", shap: -0.3 },
        { feature: "Chronic kidney disease", value: "eGFR 34", shap: -0.2 },
        { feature: "Chest pain or pressure", value: "denied", shap: -0.15 },
      ],
    },
    analysis: null,
    alerts: [],
  };
  const a = await analyze(patient);
  const print = (title: string, lines: CitedText[]) => {
    console.log(`\n== ${title}`);
    for (const l of lines) {
      console.log(`- ${l.text}`);
      for (const c of l.citations) console.log(`    [${c.source}] "${c.text}"`);
    }
  };
  print("Why MI", a.whyMi);
  print("Why not MI", a.whyNotMi);
  print("Actions", a.actions);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
