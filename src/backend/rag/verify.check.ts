// Run: npx tsx src/backend/rag/verify.check.ts
import assert from "node:assert/strict";
import { summaryFits } from "./verify";

// stemi-2019#42, recommendation 24.
const thromb = "We recommend that upfront thrombectomy not be performed routinely in patients with STEMI who undergo primary PCI (Strong Recommendation, High-Quality Evidence).";
assert.ok(summaryFits("Upfront thrombectomy should not be performed routinely in STEMI patients undergoing primary PCI.", thromb));
assert.ok(!summaryFits("Upfront thrombectomy is recommended routinely in patients with STEMI who undergo primary PCI.", thromb)); // flip
assert.ok(!summaryFits("Upfront thrombectomy is recommended in patients with STEMI who undergo primary PCI.", thromb)); // dropped "not"
assert.ok(!summaryFits("Upfront thrombectomy should not be performed routinely in NSTEMI patients undergoing primary PCI.", thromb)); // STEMI -> NSTEMI
assert.ok(!summaryFits("Upfront thrombectomy should never be performed in STEMI patients.", thromb)); // "never" not in span

const tica = "Ticagrelor 90 mg twice daily is recommended in addition to ASA.";
assert.ok(summaryFits("Give ticagrelor 90 mg twice daily with ASA.", tica));
assert.ok(!summaryFits("Give ticagrelor 10 mg once daily with ASA.", tica)); // dose and frequency swap
assert.ok(!summaryFits("Give ticagrelor 90 mg once daily with ASA.", tica)); // frequency swap
assert.ok(!summaryFits("Reperfuse within 10 seconds.", "Reperfuse within 10 minutes.")); // unit swap
assert.ok(summaryFits("Troponin is repeated at 3 hours.", "Repeat troponin at 3 hours after presentation."));
console.log("verify.check ok");
