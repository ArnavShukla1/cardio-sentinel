// Run: npx tsx src/backend/alerts/alert.check.ts
import assert from "node:assert/strict";
import type { Patient } from "@/shared/types";
import { ALERT_THRESHOLD } from "@/shared/risk";
import { hasRedFlag, redFlagsIn } from "./redFlag";
import { acknowledgeAlert, alertsFor, createAlert, crossedUp } from "./alert";
import { getPatient, savePatient } from "@/backend/store/store";

// Red flags: hits
for (const t of [
  "It feels like crushing pain in my chest",
  "my chest feels like an elephant is sitting on it",
  "the pain is spreading to my left arm",
  "pressure going up into my jaw",
  "I can't breathe properly",
  "severe shortness of breath since an hour",
  "Severe chest tightness",
]) assert.ok(hasRedFlag(t), `should flag: ${t}`);

// Red flags: misses, including negated mentions
for (const t of [
  "no chest pain, just tired",
  "I have a mild cough",
  "denies severe shortness of breath",
  "my arm is sore from the IV",
  "I feel a bit short of breath when walking",
  "",
]) assert.ok(!hasRedFlag(t), `should not flag: ${t}`);
assert.deepEqual(redFlagsIn("crushing chest pain going to my jaw and I cannot breathe"), [
  "crushing chest pain", "pain spreading to arm or jaw", "severe shortness of breath",
]);

// Upward crossing only
const T = ALERT_THRESHOLD;
assert.ok(crossedUp(T - 0.01, T));
assert.ok(!crossedUp(T, T + 0.1)); // already above
assert.ok(!crossedUp(T + 0.1, T - 0.1)); // downward
assert.ok(!crossedUp(null, T + 0.1));

const base: Patient = {
  id: "chk1", bed: "7", age: 64, sex: "M", admissionReason: "Shortness of breath", note: "",
  features: null, events: [], reports: [], riskHistory: [], analysis: null, alerts: [],
  model: { probability: T - 0.02, topDrivers: [], imputedFields: [] },
};
const after: Patient = {
  ...base,
  model: { probability: T + 0.2, imputedFields: [], topDrivers: [
    { feature: "Age", value: 64, shap: -0.1 },
    { feature: "Troponin", value: "185 → 342 ng/L", shap: 1.2 },
  ] },
  analysis: { whyMi: [], whyNotMi: [], actions: [], generatedAt: "", treatment: [], nextTest: { test: "Repeat ECG", ifHigh: 0.5, ifNormal: 0.2 } },
};

const a = createAlert(after, "threshold");
assert.match(a.message, /^Bed 7 · MI risk \d+% \(high\) · Troponin: 185 → 342 ng\/L · Next: Repeat ECG$/);
assert.equal(a.acknowledgedAt, null);
assert.equal(createAlert(after, "red_flag", "crushing chest pain").message, "Bed 7 · Red flag reported: crushing chest pain · Assess at bedside now");

// alertsFor: crossing raises one; an unacknowledged one blocks a duplicate; a report red flag raises its own
assert.deepEqual(alertsFor(base, after).map((x) => x.reason), ["threshold"]);
assert.deepEqual(alertsFor(base, { ...after, alerts: [a] }).map((x) => x.reason), []);
assert.deepEqual(alertsFor(after, after, "pain spreading to my jaw").map((x) => x.reason), ["red_flag"]);
assert.deepEqual(alertsFor(null, after).map((x) => x.reason), ["threshold"]); // admitted already high

// Acknowledge through the store; second ack keeps the first time
savePatient({ ...after, alerts: [a] });
const ack = acknowledgeAlert(a.id);
assert.ok(ack?.acknowledgedAt);
assert.equal(getPatient("chk1")?.alerts[0].acknowledgedAt, ack.acknowledgedAt);
assert.equal(acknowledgeAlert(a.id)?.acknowledgedAt, ack.acknowledgedAt);
assert.equal(acknowledgeAlert("nope"), null);

console.log("alert.check ok");
