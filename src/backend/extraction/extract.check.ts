// Run: npx tsx src/backend/extraction/extract.check.ts
import assert from "node:assert/strict";
import { validate } from "./extract";

// Out-of-range and wrong-type values become null; valid ones survive; missing keys become null.
const out = validate({ age: 250, sex: "M", troponin_ng_l: "high", heart_rate: 98, admission_reason: "SOB" });
assert.deepEqual(out, { age: null, sex: "M", troponin_ng_l: null, heart_rate: 98, systolic_bp: null, admission_reason: "SOB" });
console.log("extract.check ok");
