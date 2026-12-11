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
assert.match(facts, /down:\n- none\n/); // an unmeasured value is not a finding against MI
assert.match(facts, /Not measured \(no finding either way\): chest pain/);
assert.match(facts, /"troponin_ng_l":342/); // features passed through generically
assert.match(patientFacts({ ...p, model: null }), /up:\n- none/);

const cite = (sourceId: string, text: string) => ({ text, sourceId, source: "", passage: "" });
const line = (text: string, ...citations: ReturnType<typeof cite>[]) => ({ text, citations });
const kept = guidelineBacked([
  line("Troponin rose from 185 to 342 ng/L, a rise above the 99th percentile", cite("patient", "Troponin rose from 185 to 342 ng/L"), cite("stemi-2019#3", "a rise above the 99th percentile")),
  line("Troponin rose from 185 to 342 ng/L", cite("patient", "Troponin rose from 185 to 342 ng/L")), // patient only
  line("Troponin 185 to 342 ng/L over 3 h with T-wave Inverted confirms type 1 MI per CCS-AMI criteria", cite("patient", "Troponin 185 to 342 ng/L over 3 h with T-wave Inverted"), cite("ccs#1", "CCS-AMI criteria")), // uncited inference
  line("STEMI management confirms ECG changes and troponin define acute MI", cite("stemi-2019#1", "STEMI management")), // one cited phrase
  line("Uncited claim"),
]);
assert.deepEqual(kept.map((l) => [l.text.slice(0, 13), l.citations.map((c) => c.sourceId)]), [["Troponin rose", ["stemi-2019#3"]]]);
assert.equal(patientFacts({ ...p, model: { ...p.model!, topDrivers: [{ feature: "x", value: 1, shap: 0 }] } }).includes("- x"), false); // zero SHAP listed nowhere
console.log("analyze.check ok");
