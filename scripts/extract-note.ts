// Usage: npx tsx --env-file=.env.local scripts/extract-note.ts [data/notes/shah.txt]
import { readFileSync } from "node:fs";
import { extractFeatures } from "@/backend/extraction/extract";

const path = process.argv[2] ?? "data/notes/shah.txt";
extractFeatures(readFileSync(path, "utf8")).then((r) => console.log(JSON.stringify(r, null, 2)));
