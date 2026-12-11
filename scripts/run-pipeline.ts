// Usage: npx tsx --env-file=.env.local scripts/run-pipeline.ts [data/notes/shah.txt]
// Puts the note on seed patient p1 and runs the pipeline on it.
import { readFileSync } from "node:fs";
import { getPatient, savePatient } from "@/backend/store/store";
import { runPipeline } from "@/backend/pipeline/run";

const p1 = getPatient("p1")!;
savePatient({ ...p1, admissionReason: "", note: readFileSync(process.argv[2] ?? "data/notes/shah.txt", "utf8") });
runPipeline("p1").then((p) => console.log(JSON.stringify({ ...p, note: `${p.note.length} chars` }, null, 2)));
