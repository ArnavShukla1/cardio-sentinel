// Run: npx tsx src/backend/voice/voice.check.ts   (no API key needed: every case here fails before calling Cohere)
import assert from "node:assert/strict";
import { looksUnclear, transcribe, translate } from "./voice";

(async () => {
  await assert.rejects(transcribe("AAAA", "de", "audio/wav"), /de is not supported/);
  await assert.rejects(transcribe("AAAA", "en", "audio/webm;codecs=opus"), /audio\/webm is not supported/);
  await assert.rejects(transcribe("", "en", "audio/wav"), /empty audio/);
  assert.equal(await translate("Chest pain", "en", "en-CA"), "Chest pain"); // same language: no call
  assert.equal(await translate("  ", "pa", "en"), "  ");
  // Junk the transcriber produced for Hindi in testing, versus real answers
  assert.ok(looksUnclear(" 尼西 尼 尼 尼 尼 尼 尼 尼 尼 尼", "hi"));
  assert.ok(looksUnclear("My head hurts. My head hurts. My head hurts. My head hurts.", "en"));
  assert.ok(looksUnclear("  ...  ", "en"));
  assert.ok(!looksUnclear("मेरे सीने में भारी दबाव है और दर्द बाएँ हाथ तक जा रहा है।", "hi"));
  // What the transcriber returned for a real Hindi speaker: English-sounding guesses
  assert.ok(looksUnclear("Meh, both sick, feel corahou.", "hi"));
  assert.ok(looksUnclear("My bold sick feel caring here.", "hi"));
  assert.ok(!looksUnclear("ਮੇਰੀ ਛਾਤੀ ਵਿੱਚ ਦਰਦ ਹੈ", "pa"));
  assert.ok(!looksUnclear("J'ai une douleur dans la poitrine et j'ai du mal à respirer.", "fr"));
  assert.ok(!looksUnclear("My chest feels tight and I am sweating.", "en"));
  console.log("voice.check ok");
})();
