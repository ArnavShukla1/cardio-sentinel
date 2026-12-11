import { existsSync, readFileSync } from "node:fs";
import { co, withBackoff } from "@/backend/cohere/client";
import { config } from "@/backend/config";
import { INDEX_PATH, type Audience, type GuidelineChunk, type IndexedChunk } from "./guidelines";

export type { GuidelineChunk } from "./guidelines";

let index: IndexedChunk[] | undefined;
function load(): IndexedChunk[] {
  if (index) return index;
  if (!existsSync(INDEX_PATH)) throw new Error(`no guideline index: run npx tsx --env-file=.env.local scripts/index-guidelines.ts`);
  const file = JSON.parse(readFileSync(INDEX_PATH, "utf8")) as { embedModel: string; chunks: IndexedChunk[] };
  if (file.embedModel !== config.embedModel) throw new Error(`index built with ${file.embedModel}, config uses ${config.embedModel}: rebuild it`);
  return (index = file.chunks);
}

const cosine = (a: number[], b: number[]) => {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return dot / Math.sqrt(na * nb);
};

/** Embed the query, take the 25 nearest chunks, rerank, keep the top N. */
export async function retrieve(query: string, topN = 4, audience: Audience = "clinician"): Promise<GuidelineChunk[]> {
  const chunks = load().filter((c) => c.audience === audience);
  const res = await withBackoff(() => co.embed({ model: config.embedModel, texts: [query], inputType: "search_query", embeddingTypes: ["float"] }));
  const q = res.embeddings.float![0];
  const candidates = chunks
    .map((c) => ({ c, s: cosine(q, c.embedding) }))
    .sort((a, b) => b.s - a.s)
    .slice(0, 25)
    .map((x) => x.c);
  if (!candidates.length) return []; // e.g. no patient guide indexed; rerank rejects an empty list
  const ranked = await withBackoff(() =>
    co.rerank({ model: config.rerankModel, query, documents: candidates.map((c) => `${c.source}\n${c.section}\n\n${c.text}`), topN }),
  );
  return ranked.results.map((r) => {
    const { embedding, ...chunk } = candidates[r.index];
    void embedding; // not sent on to callers
    return chunk;
  });
}
