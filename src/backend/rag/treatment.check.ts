// Run: npx tsx src/backend/rag/treatment.check.ts
import assert from "node:assert/strict";
import { verify } from "./treatment";
import type { GuidelineChunk } from "./retrieve";

const doc = (id: string, text: string) => [id, { id, text, source: "G", page: 1 } as GuidelineChunk] as const;
const docs = new Map([
  doc("a#1", "We recommend **ASA 81 mg** daily after MI.$^{12}$ In PLATO, ticagrelor reduced CV death (HR, 0.84)."),
  doc("b#2", "Moderate CKD (eGFR 30-59) is a minor bleeding risk criterion."),
  doc("c#3", "<tr><td><ul><li>If LDL-C &gt; 1.8 mmol/L</li><li>consider ezetimibe</li></ul></td></tr>"),
]);
const claim = (text: string, source: string, quote: string) => ({ text, source, quote });
const items = verify(
  {
    treatments: [
      {
        treatment: claim("ASA 81 mg daily", "a#1", "We recommend ASA 81 mg daily after MI."), // markdown and superscript ignored
        benefit: claim("Lower CV death", "a#1", "ticagrelor reduced CV death (HR, 0.84)"),
        caution: claim("CKD bleeding risk", "a#1", "Moderate CKD (eGFR 30-59)"), // quote is in b#2, not the cited a#1: cite b#2
      },
      { treatment: claim("Ezetimibe", "c#3", "If LDL-C > 1.8 mmol/L consider ezetimibe"), benefit: null, caution: null }, // HTML table text
      { treatment: claim("Invented drug", "a#1", "We recommend magic 5 mg daily"), benefit: null, caution: null },
      { treatment: claim("Too short", "a#1", "ASA"), benefit: null, caution: null },
    ],
  },
  docs,
);
assert.deepEqual(
  items.map((i) => [i.treatment.text, i.benefit?.text ?? null, i.caution?.text ?? null]),
  [
    ["ASA 81 mg daily", "Lower CV death", "CKD bleeding risk"],
    ["Ezetimibe", null, null],
  ],
);
assert.deepEqual([items[0].treatment, items[0].caution!].map((t) => t.citations[0].sourceId), ["a#1", "b#2"]);
console.log("treatment.check ok");
