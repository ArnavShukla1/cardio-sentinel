// Run: npx tsx src/backend/messages/messages.check.ts   (offline: English to an English-speaking patient needs no Cohere call)
import assert from "node:assert/strict";
import type { Patient } from "@/shared/types";
import { getPatient, savePatient } from "@/backend/store/store";
import { acceptPatientReport } from "@/backend/pipeline/patientReport";
import { markRead, MessageError, MessageRequest, messageAudio, sendMessage } from "./messages";

const base: Patient = {
  id: "check-msg", bed: "9Y", age: 70, sex: "F", admissionReason: "Fall", note: "70F after a fall.",
  features: null, events: [], reports: [], riskHistory: [], model: null, analysis: null, alerts: [],
};

(async () => {
  assert.ok(!MessageRequest.safeParse({ text: "  " }).success, "empty message rejected");
  assert.ok(MessageRequest.safeParse({ audioBase64: "AAAA" }).success);
  await assert.rejects(sendMessage("nobody", { text: "hi" }), (e) => e instanceof MessageError && e.status === 404);

  savePatient(base);
  const m = await sendMessage(base.id, { text: " Your troponin is back. A nurse is coming. ", audioBase64: "UklGRg==", audioMimeType: "audio/wav" });
  assert.equal(m.originalText, "Your troponin is back. A nurse is coming.");
  assert.equal(m.translatedText, m.originalText, "no language yet: English, no translation call");
  assert.equal(m.from, "Your care team");
  assert.equal(m.hasAudio, true);
  assert.deepEqual(messageAudio(m.id), { base64: "UklGRg==", mimeType: "audio/wav" });
  assert.equal(getPatient(base.id)!.messages!.length, 1);
  assert.ok(!("audioBase64" in getPatient(base.id)!.messages![0]), "audio is not stored on the patient");

  const read = markRead(base.id, m.id)!;
  assert.ok(read.readAt);
  assert.equal(markRead(base.id, m.id)!.readAt, read.readAt, "first read time kept");
  assert.equal(markRead(base.id, "nope"), null);

  // A tablet check-in sets the language messages are translated into
  acceptPatientReport(base.id, { type: "patient_report", language: "pa-IN", text: "ਦਰਦ", bodyMap: [] });
  assert.equal(getPatient(base.id)!.language, "pa");
  console.log("messages.check ok");
})();
