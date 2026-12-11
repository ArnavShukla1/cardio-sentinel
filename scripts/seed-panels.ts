// Regenerates data/seed-panels.json: analysis, nextTest and treatment plan for each seeded patient, one at a time.
// Run: npx tsx --env-file=.env.local scripts/seed-panels.ts  (needs the model service). Re-run after the real model lands.
import { writeFileSync } from "node:fs";
import { seedPatients } from "@/backend/store/seed";
import { predict } from "@/backend/model/predict";
import { analyze } from "@/backend/rag/analyze";
import { nextTest } from "@/backend/model/nextTest";
import { proposeTreatment } from "@/backend/rag/treatment";

const tries = async <T>(f: () => Promise<T>): Promise<T> => {
  for (let i = 0; ; i++) try { return await f(); } catch (e) { if (i === 2) throw e; console.error("  retry:", (e as Error).message); }
};
(async () => {
  const out: Record<string, unknown> = {};
  for (const s of seedPatients) {
    const p = { ...s, model: await predict(s.features!) };
    const analysis = { ...(await tries(() => analyze(p))), nextTest: await nextTest(p) };
    const treatmentPlan = await tries(() => proposeTreatment(p));
    out[p.id] = { analysis, treatmentPlan };
    console.log(p.bed, p.model.tier, "points", analysis.whyMi.length, analysis.whyNotMi.length, analysis.actions.length, "next", analysis.nextTest?.test ?? "-", "treatment", treatmentPlan.length);
  }
  writeFileSync("data/seed-panels.json", JSON.stringify(out, null, 2));
})();
