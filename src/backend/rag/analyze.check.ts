// Run: npx tsx src/backend/rag/analyze.check.ts
import assert from "node:assert/strict";
import type { Patient } from "@/shared/types";
import { allowedFindings, patientFacts, verifyPoints } from "./analyze";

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

assert.equal(patientFacts({ ...p, model: { ...p.model!, topDrivers: [{ feature: "x", value: 1, shap: 0 }] } }).includes("- x"), false); // zero SHAP listed nowhere

const doc = { id: "udmi#1", source: "UDMI 2018", url: "", page: 16, section: "", text: "Many patients with chronic kidney disease (CKD) have elevation of cTn values. A rise and/or fall of cTn values &gt; 20% is required to diagnose acute MI." };
const pt = (summary: string, finding: string | null, quote: string) => ({ summary, finding, source: "udmi#1", quote });
const record = ["Chronic kidney disease: eGFR 34", "Chest pain"];
const out = verifyPoints(
  [
    pt("CKD often raises troponin chronically.", "Chronic kidney disease: eGFR 34", "Many patients with chronic kidney disease (CKD) have elevation of cTn values."), // kept
    pt("CKD often raises troponin chronically.", "no ischemic evidence", "Many patients with chronic kidney disease (CKD) have elevation of cTn values."), // finding not in record
    pt("A rise of more than 50% is required.", "Chronic kidney disease: eGFR 34", "A rise and/or fall of cTn values > 20% is required to diagnose acute MI."), // number not in quote
    pt("CKD raises troponin.", "Chronic kidney disease: eGFR 34", "patients with CKD"), // quote under 6 words
    pt("CKD often raises troponin chronically.", null, "Many patients with chronic kidney disease (CKD) have elevation of cTn values."), // finding required
    { summary: "malformed" },
  ],
  [doc],
  record,
  true,
);
assert.deepEqual(out.map((l) => l.text), ["CKD often raises troponin chronically. Patient: Chronic kidney disease: eGFR 34"]);
assert.equal(out[0].citations[0].text, "Many patients with chronic kidney disease (CKD) have elevation of cTn values."); // the guideline's own sentence
// Only a measured driver line or the admission reason counts as a finding: not age, sex, headings, a denied or
// not-measured item, or JSON from the record.
assert.deepEqual(allowedFindings(p), ["troponin ng l: 342", "Shortness of breath"]);
const q = "Many patients with chronic kidney disease (CKD) have elevation of cTn values.";
for (const f of ["M", "64", "Findings pushing it down:", "Chest pain or pressure", "chest pain: not measured", "chest pain", '"troponin_ng_l":342', "eGFR 34"])
  assert.equal(verifyPoints([pt("CKD often raises troponin chronically.", f, q)], [doc], allowedFindings(p), true).length, 0, f);
assert.equal(verifyPoints([pt("CKD often raises troponin chronically.", "Troponin NG L: 342", q)], [doc], allowedFindings(p), true).length, 1); // case-insensitive
assert.equal(verifyPoints([pt("CKD often raises troponin chronically.", "chest pain", q)], [doc], record, true).length, 1); // admission reason
assert.equal(verifyPoints([pt("A rise and/or fall of more than 20% is needed.", null, "A rise and/or fall of cTn values > 20% is required to diagnose acute MI.")], [doc], record, false).length, 0); // "more than" not in quote
console.log("analyze.check ok");
