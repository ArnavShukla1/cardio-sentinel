// Run: npx tsx src/backend/pipeline/run.check.ts
import assert from "node:assert/strict";
import { emptyFeatures } from "@/shared/features";
import type { Patient } from "@/shared/types";
import { config } from "@/backend/config";
import { shouldRerunLlm } from "./run";

const T = config.alertThreshold;
const d = config.rerunRiskDelta;
const p = (probability: number | null, over: Partial<Patient> = {}): Patient => ({
  id: "r1", bed: "1", age: 60, sex: "M", admissionReason: "", note: "",
  features: emptyFeatures(), events: [], reports: [], riskHistory: [], analysis: null, alerts: [],
  model: probability == null ? null : { probability, topDrivers: [], imputedFields: [] },
  ...over,
});

// Nothing to explain yet
assert.ok(!shouldRerunLlm(p(0.3), p(0.3)), "nothing changed");
assert.ok(!shouldRerunLlm(p(0.3), p(null)), "nothing scored after");
assert.ok(!shouldRerunLlm(p(null), p(null)), "never scored");

// First score always explains
assert.ok(shouldRerunLlm(p(null), p(0.01)), "first score");

// Risk moved by the delta, either way
assert.ok(!shouldRerunLlm(p(0.3), p(0.3 + d / 2)), "small move up");
assert.ok(!shouldRerunLlm(p(0.3), p(0.3 - d / 2)), "small move down");
assert.ok(shouldRerunLlm(p(0.3), p(0.3 + d * 1.01)), "moved up by the delta");
assert.ok(shouldRerunLlm(p(0.3), p(0.3 - d * 1.01)), "moved down by the delta");

// Crossing the alert threshold, either way
assert.ok(shouldRerunLlm(p(T - 0.001), p(T)), "crossed up");
assert.ok(shouldRerunLlm(p(T), p(T - 0.001)), "crossed down");
assert.ok(!shouldRerunLlm(p(T + 0.1), p(T + 0.05)), "moved above the threshold, no crossing");

// The scored record changed
const lab = { kind: "lab" as const, lab: { test: "troponin" as const, value: 342, collected_h: 3, available_h: 4 } };
const ev = { id: "e", kind: "lab" as const, label: "", value: "", availableAt: "", update: lab };
assert.ok(shouldRerunLlm(p(0.3), p(0.3, { events: [ev] })), "new lab result");
assert.ok(shouldRerunLlm(p(0.3), p(0.3, { features: { ...emptyFeatures(), complaint_text: "chest pain" } })), "record changed");

// A patient-report event is not scored by itself
const report = { id: "r", kind: "patient_report" as const, label: "", value: "", availableAt: "" };
assert.ok(!shouldRerunLlm(p(0.3), p(0.3, { events: [report] })), "unscored event only");

console.log("run.check ok");
