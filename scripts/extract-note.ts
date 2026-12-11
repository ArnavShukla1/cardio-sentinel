// Usage: npx tsx --env-file=.env.local scripts/extract-note.ts [data/notes/shah.txt]
// data/notes/shah.txt is the Shah note as raw text copied out of the challenge PDF, the realistic paste.
import { readFileSync } from "node:fs";
import { extractRecord } from "@/backend/extraction/extract";
import { buildFeatures } from "@/backend/model/features";

const path = process.argv[2] ?? "data/notes/shah.txt";
extractRecord(readFileSync(path, "utf8")).then((record) => {
  const f = buildFeatures(record);
  const set = Object.fromEntries(Object.entries(f).filter(([, v]) => v !== null && v !== 0));
  console.log(JSON.stringify({ record, nonzeroFeatures: set }, null, 2));
});
