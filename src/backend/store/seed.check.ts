// Run: npx tsx src/backend/store/seed.check.ts   (offline: the model service is faked down, then stubbed)
import assert from "node:assert/strict";
import { PatientFeatures } from "@/shared/features";
import { beds, seedPatients } from "./seed";
import { listPatients } from "./store";

process.env.MODEL_SERVICE_URL = "http://127.0.0.1:9"; // nothing listens here: an outage

(async () => {
  const { scoreUnscored } = await import("@/backend/pipeline/run"); // after the URL is set
  for (const p of seedPatients) {
    assert.ok(PatientFeatures.safeParse(p.features).success, `seed ${p.id} has a valid record`);
    assert.ok(beds.includes(p.bed), `seed ${p.id} is on a ward bed`);
  }
  assert.equal(new Set(seedPatients.map((p) => p.bed)).size, seedPatients.length, "one patient per bed");

  await scoreUnscored(); // service down: no throw, still unscored
  assert.ok(listPatients().every((p) => p.model === null && p.riskHistory.length === 0));

  process.env.MODEL_STUB = "1";
  await Promise.all([scoreUnscored(), scoreUnscored()]); // two listings at once score each patient once
  assert.ok(listPatients().every((p) => p.model !== null && p.riskHistory.length === 1));
  await scoreUnscored(); // already scored: no new point
  assert.ok(listPatients().every((p) => p.riskHistory.length === 1));
  console.log("seed.check ok");
})();
