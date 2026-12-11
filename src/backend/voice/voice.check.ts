// Run: npx tsx src/backend/voice/voice.check.ts   (no API key needed: every case here fails before calling Cohere)
import assert from "node:assert/strict";
import { transcribe, translate } from "./voice";

(async () => {
  await assert.rejects(transcribe("AAAA", "hi", "audio/wav"), /hi is not supported/);
  await assert.rejects(transcribe("AAAA", "pa-IN", "audio/wav"), /pa-IN is not supported/);
  await assert.rejects(transcribe("AAAA", "en", "audio/webm;codecs=opus"), /audio\/webm is not supported/);
  await assert.rejects(transcribe("", "en", "audio/wav"), /empty audio/);
  assert.equal(await translate("Chest pain", "en", "en-CA"), "Chest pain"); // same language: no call
  assert.equal(await translate("  ", "pa", "en"), "  ");
  console.log("voice.check ok");
})();
