// Run: npx tsx src/backend/rag/chunk.check.ts
import assert from "node:assert/strict";
import { chunkPages } from "./chunk";

const para = (k: number) => Array.from({ length: 100 }, (_, i) => `w${k}_${i}`).join(" ");
const pages = [
  `Wong et al.\n\n111\n\n# Reperfusion\n\n${para(1)}\n\n${para(2)}\n\n${para(3)}`,
  `${para(4)}\n\n## Antiplatelet therapy\n\n${para(5)}`,
];
const c = chunkPages(pages, 250);
assert.deepEqual(c.map((x) => [x.page, x.section, x.text.split("\n\n").length]), [
  [1, "Reperfusion", 2], // 3 paragraphs of 100 words split at 250
  [1, "Reperfusion", 2], // runs onto page 2, keeps its start page
  [2, "Antiplatelet therapy", 1], // new heading starts a new chunk
]);
assert.ok(!c.some((x) => x.text.includes("Wong et al."))); // running header dropped
assert.equal(chunkPages([para(1) + " " + para(2) + " " + para(3)], 100).length, 1); // a long table stays whole
console.log("chunk.check ok");
