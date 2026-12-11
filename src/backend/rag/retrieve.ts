export interface GuidelineChunk {
  id: string;
  source: string;
  text: string;
}

/** Embed the query, pull ~20 candidates from the vector store, rerank, keep the top 3 to 5. */
export async function retrieve(query: string, topN = 4): Promise<GuidelineChunk[]> {
  throw new Error(`not implemented: retrieve (${query}, ${topN})`);
}
