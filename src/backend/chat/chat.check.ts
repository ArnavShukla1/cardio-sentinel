// Run: npx tsx src/backend/chat/chat.check.ts
import assert from "node:assert/strict";
import { emptyFeatures } from "@/shared/features";
import type { GuidelineChunk } from "@/backend/rag/retrieve";
import { toReply, whatIfOverrides } from "./chat";

const record = { ...emptyFeatures(), age: 64, complaint_text: "chest pain", labs: [{ test: "troponin" as const, value: 12, collected_h: 0.5, available_h: 1 }] };

// whatIfOverrides: a valid echo with one change keeps the change and the untouched fields
const change = whatIfOverrides(JSON.stringify({ record: { ...record, labs: [...record.labs, { test: "troponin", value: 500, collected_h: 3, available_h: 3.5 }] } }));
assert.ok(typeof change !== "string");
assert.equal(change.labs!.length, 2);
assert.equal(change.age, 64);

// A partial echo (only the changed fields) also validates: the model may send just what it changes
const partial = whatIfOverrides(JSON.stringify({ record: { complaint_text: "crushing chest pain" } }));
assert.ok(typeof partial !== "string");
assert.deepEqual(partial, { complaint_text: "crushing chest pain" });

// Bad arguments come back as a string the model can act on, never a throw
assert.equal(typeof whatIfOverrides("not json{") === "string", true, "invalid JSON");
assert.equal(typeof whatIfOverrides(undefined) === "string", true, "no arguments");
assert.equal(typeof whatIfOverrides(JSON.stringify({ record: { labs: "no" } })) === "string", true, "not the record schema");
assert.match(whatIfOverrides(JSON.stringify({ record: { labs: "no" } })) as string, /patient record/);
assert.equal(typeof whatIfOverrides(JSON.stringify({ data: record })) === "string", true, "not wrapped in { record }");

// toReply: text from the text blocks (thinking skipped), document citations mapped to passages,
// thinking citations and tool sources ignored, duplicates merged
const docs = [
  { id: "a#1", source: "UDMI 2018", page: 16, section: "Diagnosis", text: "A rise and/or fall of cTn values > 20% is required." },
  { id: "b#2", source: "CCS", page: 4, section: "Testing", text: "Repeat troponin at 3 hours." },
] as GuidelineChunk[];
const reply = toReply(
  [
    { type: "thinking", text: "internal plan" },
    { type: "text", text: "Serial testing is key. " },
    { type: "text", text: "Repeat at 3 hours." },
  ],
  [
    { type: "TEXT_CONTENT", text: "A rise and/or fall", start: 0, sources: [{ type: "document", id: "a#1" }] },
    { type: "TEXT_CONTENT", text: "A rise and/or fall", start: 0, sources: [{ type: "document", id: "a#1" }, { type: "tool", id: "what_if" }] },
    { type: "THINKING_CONTENT", text: "A rise and/or fall", start: 0, sources: [{ type: "document", id: "b#2" }] },
    { type: "TEXT_CONTENT", text: "Repeat at 3 hours", start: 5, sources: [{ type: "document", id: "b#2" }] },
    { type: "TEXT_CONTENT", text: "unknown doc", start: 8, sources: [{ type: "document", id: "zz#9" }] },
  ],
  docs,
);
assert.deepEqual(
  reply,
  {
    text: "Serial testing is key. Repeat at 3 hours.",
    citations: [
      { text: "A rise and/or fall", sourceId: "a#1", source: "UDMI 2018, p. 16", passage: docs[0].text },
      { text: "Repeat at 3 hours", sourceId: "b#2", source: "CCS, p. 4", passage: docs[1].text },
    ],
  },
  "document citations mapped and deduped; tool/thinking/unknown sources dropped",
);
assert.deepEqual(toReply(undefined, undefined, docs), { text: "", citations: [] });

console.log("chat.check ok");
