// Usage: npx tsx --env-file=.env.local scripts/extract-note.ts [data/notes/shah.txt]
// data/notes/shah.txt is the Shah note as raw text copied out of the challenge PDF, the realistic paste.
import { readFileSync } from "node:fs";
import { extractFeatures } from "@/backend/extraction/extract";

const path = process.argv[2] ?? "data/notes/shah.txt";
extractFeatures(readFileSync(path, "utf8")).then((r) => console.log(JSON.stringify(r, null, 2)));
