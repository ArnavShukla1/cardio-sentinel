// Run: npx tsx src/backend/rag/analyze.check.ts
import assert from "node:assert/strict";
import type { Patient } from "@/shared/types";
import { guidelineBacked, patientFacts } from "./analyze";

const p = {
  age: 64,
  sex: "M",
  admissionReason: "Shortness of breath",
  features: { troponin_ng_l: 342 },
  model: {
    probability: 0.6,
    imputedFields: [],
    topDrivers: [
      { feature: "troponin_ng_l", value: 342, shap: 0.9 },
      { feature: "chest_pain", value: null, shap: -0.1 },
    ],
  },
} as unknown as Patient;
const facts = patientFacts(p);
assert.match(facts, /up:\n- troponin ng l: 342\n/); // positive SHAP goes under "up"
assert.match(facts, /down:\n- chest pain: not measured\n/); // null value is named, not "null"
assert.match(facts, /"troponin_ng_l":342/); // features passed through generically
assert.match(patientFacts({ ...p, model: null }), /up:\n- none/);

const cite = (sourceId: string) => ({ text: "", sourceId, source: "", passage: "" });
const kept = guidelineBacked([
  { text: "Both", citations: [cite("patient"), cite("stemi-2019#3")] },
  { text: "Patient only", citations: [cite("patient")] },
  { text: "Uncited", citations: [] },
]);
assert.deepEqual(kept.map((l) => [l.text, l.citations.map((c) => c.sourceId)]), [["Both", ["stemi-2019#3"]]]);
console.log("analyze.check ok");
