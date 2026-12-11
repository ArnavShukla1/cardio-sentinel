// Run: npx tsx src/frontend/components/tablet/report.check.ts
import assert from "node:assert/strict";
import { buildReport } from "./report";
import { COPY, LANGUAGES } from "./i18n";
import { BODY_REGIONS } from "@/shared/bodyMap";

assert.equal(buildReport({ language: "en", text: "  ", bodyMap: [] }), null);
assert.deepEqual(buildReport({ language: "pa", text: " ਛਾਤੀ ਵਿੱਚ ਦਰਦ ", bodyMap: ["chest_center", "bogus", "chest_center", "arm_left"] }), {
  type: "patient_report", language: "pa", text: "ਛਾਤੀ ਵਿੱਚ ਦਰਦ", bodyMap: ["chest_center", "arm_left"],
});
assert.deepEqual(buildReport({ language: "hi", audio: { base64: "AAA=", mimeType: "audio/webm;codecs=opus" }, bodyMap: [] }), {
  type: "patient_report", language: "hi", audioBase64: "AAA=", audioMimeType: "audio/webm;codecs=opus", bodyMap: [],
});
// Every language has every string and a label for every body region
const keys = Object.keys(COPY.en).sort();
for (const { code } of LANGUAGES) {
  assert.deepEqual(Object.keys(COPY[code]).sort(), keys, `${code} copy keys`);
  for (const r of BODY_REGIONS) assert.ok(COPY[code].regions[r.id], `${code} region ${r.id}`);
  for (const [k, v] of Object.entries(COPY[code])) if (typeof v === "string") assert.ok(v.trim(), `${code}.${k} empty`);
}
console.log("report.check ok");
