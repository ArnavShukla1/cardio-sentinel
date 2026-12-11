// Run: npx tsx src/backend/rag/chunk.check.ts
import assert from "node:assert/strict";
import { chunkPages } from "./chunk";

const para = (k: number) => Array.from({ length: 100 }, (_, i) => `w${k}_${i}`).join(" ");
const header = "Canadian Journal of Cardiology\nVolume 35 2019";
const pages = [
  `${header}\n\n111\n\n# Reperfusion\n\n${para(1)}\n\n${para(2)}\n\n${para(3)}`,
  `${header}\n${para(4)}\n\n**Antiplatelet therapy**\n\n**RECOMMENDATION**\n\nActive cancer\n\nLiver disease`,
  `${header}\n\n### EMERGENCY WARNING SIGNS!\nCall 911 if you have:\n\n# References\n\n1. Smith J. Some trial. 2019.`,
];
const c = chunkPages(pages, 250);
assert.deepEqual(c.map((x) => [x.page, x.section]), [
  [1, "Reperfusion"], // 3 paragraphs of 100 words split at 250
  [1, "Reperfusion"], // runs onto page 2, keeps its start page
  [2, "Antiplatelet therapy"], // a one-line bold block is a heading
  [3, "EMERGENCY WARNING SIGNS!"],
]);
const all = c.map((x) => x.text).join("\n");
assert.ok(!all.includes("Canadian Journal") && !all.includes("Volume 35") && !/\b111\b/.test(all)); // running header, page number
assert.match(c[2].text, /\*\*RECOMMENDATION\*\*\n\nActive cancer\n\nLiver disease/); // label stays; short list items kept
assert.equal(c[3].text, "Call 911 if you have:"); // body run on under a heading is kept
assert.ok(!all.includes("Smith J")); // reference list skipped
assert.equal(chunkPages([para(1) + " " + para(2) + " " + para(3)], 100).length, 1); // a long table stays whole
console.log("chunk.check ok");
