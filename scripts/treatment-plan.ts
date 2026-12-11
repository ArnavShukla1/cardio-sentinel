// Print a guideline-based treatment plan for a sample NSTEMI patient:
// npx tsx --env-file=.env.local scripts/treatment-plan.ts
import { TREATMENT_PLAN_HEADER, type Patient } from "@/shared/types";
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
  console.log(TREATMENT_PLAN_HEADER);
  if (!plan.length) console.log("\n(no option verified against the guidelines)");
  for (const item of plan) {
    for (const [label, part] of [["Treatment", item.treatment], ["Reported evidence", item.benefit], ["Caution", item.caution]] as const) {
      if (part) console.log(`${label === "Treatment" ? "\n" : ""}  ${label}: ${part.text}\n      "${part.citations[0].text}" [${part.citations[0].source}]`);
    }
  }
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
