// Ask the guideline index a question: npx tsx --env-file=.env.local scripts/ask-guidelines.ts "question" [patient]
import { retrieve } from "@/backend/rag/retrieve";
import { generateCited } from "@/backend/rag/generate";

async function main() {
  const [question, audience] = process.argv.slice(2);
  const docs = await retrieve(question, 4, audience === "patient" ? "patient" : "clinician");
  for (const d of docs) console.log(`retrieved ${d.id} (${d.source}, p. ${d.page})`);
  for (const line of await generateCited(question, docs)) {
    console.log(`\n- ${line.text}`);
    for (const c of line.citations) console.log(`    [${c.source}] "${c.text}"`);
  }
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
