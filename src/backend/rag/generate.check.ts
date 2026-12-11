// Run: npx tsx src/backend/rag/generate.check.ts
import assert from "node:assert/strict";
import { toCitedLines } from "./generate";

const text = "- Start a statin before discharge.\n\n- Aim for LDL-C below 1.8 mmol/L.\nNo source for this one.";
const cite = (start: number, sourceId: string) => ({ start, citation: { text: "", sourceId, source: "", passage: "" } });
const lines = toCitedLines(text, [cite(10, "a"), cite(12, "a"), cite(text.indexOf("LDL"), "b"), cite(text.indexOf("1.8"), "c")]); // a twice: deduped
assert.deepEqual(lines.map((l) => [l.text, l.citations.map((c) => c.sourceId)]), [
  ["Start a statin before discharge.", ["a"]],
  ["Aim for LDL-C below 1.8 mmol/L.", ["b", "c"]],
  ["No source for this one.", []],
]);
console.log("generate.check ok");
