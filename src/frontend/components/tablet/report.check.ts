// Run: npx tsx src/frontend/components/tablet/report.check.ts
import assert from "node:assert/strict";
import { buildReport } from "./report";
import { encodeWav } from "./wav";
import { COPY, LANGUAGES } from "./i18n";
import { BODY_REGIONS } from "@/shared/bodyMap";

assert.equal(buildReport({ language: "en", text: "  ", bodyMap: [] }), null);
assert.deepEqual(buildReport({ language: "pa", text: " ਛਾਤੀ ਵਿੱਚ ਦਰਦ ", bodyMap: ["chest_center", "bogus", "chest_center", "arm_left"] }), {
  type: "patient_report", language: "pa", text: "ਛਾਤੀ ਵਿੱਚ ਦਰਦ", bodyMap: ["chest_center", "arm_left"],
});
assert.deepEqual(buildReport({ language: "fr", audio: { base64: "AAA=", mimeType: "audio/wav" }, bodyMap: [] }), {
  type: "patient_report", language: "fr", audioBase64: "AAA=", audioMimeType: "audio/wav", bodyMap: [],
});
// Hindi voice is sent along with the transcript the patient confirmed
assert.equal(buildReport({ language: "hi", text: "सीने में दर्द", audio: { base64: "AAA=", mimeType: "audio/wav" }, bodyMap: [] })?.audioBase64, "AAA=");
// Voice in a language the tablet doesn't offer is dropped, never sent
assert.equal(buildReport({ language: "de", audio: { base64: "AAA=", mimeType: "audio/wav" }, bodyMap: [] }), null);
// WAV header: RIFF/WAVE, PCM mono 16 kHz 16-bit, clipped samples
const wav = new DataView(encodeWav(new Float32Array([0, 1, -1, 2])));
const tag = (at: number) => String.fromCharCode(...[0, 1, 2, 3].map((i) => wav.getUint8(at + i)));
assert.deepEqual([tag(0), tag(8), tag(12), tag(36)], ["RIFF", "WAVE", "fmt ", "data"]);
assert.deepEqual([wav.getUint16(20, true), wav.getUint16(22, true), wav.getUint32(24, true), wav.getUint16(34, true)], [1, 1, 16000, 16]);
assert.equal(wav.byteLength, 44 + 8);
assert.deepEqual([1, 2, 3].map((i) => wav.getInt16(44 + i * 2, true)), [32767, -32768, 32767]);
// Every language has every string and a label for every body region
const keys = Object.keys(COPY.en).sort();
for (const { code } of LANGUAGES) {
  assert.deepEqual(Object.keys(COPY[code]).sort(), keys, `${code} copy keys`);
  for (const r of BODY_REGIONS) assert.ok(COPY[code].regions[r.id], `${code} region ${r.id}`);
  for (const [k, v] of Object.entries(COPY[code])) if (typeof v === "string") assert.ok(v.trim(), `${code}.${k} empty`);
}
console.log("report.check ok");
