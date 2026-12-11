// Print a guideline-based treatment plan for a sample NSTEMI patient:
// npx tsx --env-file=.env.local scripts/treatment-plan.ts
import type { Patient } from "@/shared/types";
import { proposeTreatment } from "@/backend/rag/treatment";

// Features are cast loosely: the feature schema is about to change and the prompt only stringifies them.
const patient = {
  id: "demo",
  bed: "4B",
  age: 64,
  sex: "M",
  admissionReason: "Chest pressure at rest for 2 hours",
  note: "",
  features: {
    troponin_ng_l: [185, 342],
    ecg: "new T-wave inversion V4-V6, no ST elevation",
    diabetes: "type 2",
    egfr_ml_min: 34,
    heart_rate: 92,
    systolic_bp: 138,
  } as unknown as Patient["features"],
  events: [],
  reports: [],
  riskHistory: [],
  model: { probability: 0.8, topDrivers: [], imputedFields: [] },
  analysis: null,
  alerts: [],
} satisfies Patient;

async function main() {
  const plan = await proposeTreatment(patient);
  for (const item of plan) {
    for (const [label, part] of [["Treatment", item.treatment], ["Benefit", item.benefit], ["Caution", item.caution]] as const) {
      if (!part) continue;
      console.log(`${label === "Treatment" ? "\n" : "  "}${label}: ${part.text}`);
      for (const c of part.citations) console.log(`      [${c.source}] "${c.text}"`);
    }
  }
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
