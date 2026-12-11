// Build the guideline index: npx tsx --env-file=.env.local scripts/index-guidelines.ts
// Needs poppler-utils (pdftoppm). Put the PDFs in data/guidelines/raw/ (see data/guidelines/README.md).
// Each page goes to Cohere parse once and is cached in data/guidelines/text/, so a rerun only embeds.
// Output: data/guidelines/index.json. Guideline text is copyrighted and the repo is public: nothing here is committed.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { co, withBackoff } from "@/backend/cohere/client";
import { config } from "@/backend/config";
import { GUIDELINES, INDEX_PATH, type IndexedChunk } from "@/backend/rag/guidelines";
import { chunkPages } from "@/backend/rag/chunk";

const RAW = "data/guidelines/raw";
const TEXT = "data/guidelines/text";

async function parsePages(id: string, pdf: string): Promise<string[]> {
  const dir = join(TEXT, id);
  mkdirSync(dir, { recursive: true });
  const pages = Number(/Pages:\s+(\d+)/.exec(execFileSync("pdfinfo", [pdf], { encoding: "utf8" }))![1]);
  const out: string[] = [];
  for (let p = 1; p <= pages; p++) {
    const cached = join(dir, `${p}.md`);
    if (!existsSync(cached)) {
      const tmp = mkdtempSync(join(tmpdir(), "page-"));
      execFileSync("pdftoppm", ["-f", `${p}`, "-l", `${p}`, "-r", "150", "-png", "-singlefile", pdf, join(tmp, "page")]);
      const png = readFileSync(join(tmp, "page.png")).toString("base64");
      rmSync(tmp, { recursive: true });
      const res = await withBackoff(() =>
        co.parse({ model: config.parseModel, document: { type: "image_url", imageUrl: `data:image/png;base64,${png}` }, outputFormat: "markdown" }),
      );
      // Never cache a truncated or non-markdown page: reruns never re-parse a cached one.
      if (res.finishReason && res.finishReason !== "COMPLETE") throw new Error(`parse ${id} p${p}: ${res.finishReason}`);
      writeFileSync(cached, res.pages.map((pg) => (pg.type === "markdown" ? pg.markdown.content : "")).join("\n\n"));
      console.log(`  parsed ${id} p${p}/${pages}`);
    }
    out.push(readFileSync(cached, "utf8"));
  }
  return out;
}

async function main() {
  const chunks: Omit<IndexedChunk, "embedding">[] = [];
  for (const g of GUIDELINES) {
    const pdf = join(RAW, g.file);
    if (!existsSync(pdf)) {
      console.log(`skip ${g.id}: ${pdf} missing (${g.url})`);
      continue;
    }
    const pages = await parsePages(g.id, pdf);
    const mine = chunkPages(pages).map((c, i) => ({ id: `${g.id}#${i}`, source: g.title, url: g.url, audience: g.audience, ...c }));
    console.log(`${g.id}: ${pages.length} pages -> ${mine.length} chunks`);
    chunks.push(...mine);
  }

  const embeddings: number[][] = [];
  for (let i = 0; i < chunks.length; i += 96) {
    const batch = chunks.slice(i, i + 96).map((c) => `${c.source}\n${c.section}\n\n${c.text}`);
    const res = await withBackoff(() => co.embed({ model: config.embedModel, texts: batch, inputType: "search_document", embeddingTypes: ["float"] }));
    embeddings.push(...res.embeddings.float!);
  }
  writeFileSync(INDEX_PATH, JSON.stringify({ embedModel: config.embedModel, chunks: chunks.map((c, i) => ({ ...c, embedding: embeddings[i] })) }));
  console.log(`wrote ${INDEX_PATH}: ${chunks.length} chunks from ${new Set(chunks.map((c) => c.source)).size} guidelines`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
