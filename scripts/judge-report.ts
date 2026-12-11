// Live check of the LLM alert judge (needs .env.local and the model service):
//   npx tsx --env-file=.env.local scripts/judge-report.ts
import assert from "node:assert/strict";
import { seedPatients } from "@/backend/store/seed";
import { predict } from "@/backend/model/predict";
import { judgeReport } from "@/backend/alerts/judge";
import type { PatientReport } from "@/shared/types";

const report = (englishText: string): PatientReport =>
  ({ id: "r", language: "en", originalText: englishText, englishText, bodyMap: [], submittedAt: new Date().toISOString() });
(async () => {
  const s = seedPatients.find((p) => p.bed === "5B")!;
  const p = { ...s, model: await predict(s.features!) };
  const cases: [string, boolean][] = [
    ["My chest feels strange and kind of tight, and I am sweating a lot. I feel scared.", true],
    ["Can I please have another blanket and some water?", false],
    ["The stomach ache from this morning is gone now, I feel much better.", false],
  ];
  for (const [text, want] of cases) {
    const reason = await judgeReport(p, report(text));
    console.log(want === !!reason ? "ok  " : "FAIL", JSON.stringify(text), "->", reason ?? "no alert");
    assert.equal(!!reason, want);
  }
  console.log("judge ok");
})();
