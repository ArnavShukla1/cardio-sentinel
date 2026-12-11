export interface PageChunk {
  page: number; // 1-based page the chunk starts on
  section: string; // nearest markdown heading above it
  text: string;
}

const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

/**
 * Splits parsed markdown pages into ~maxWords chunks of whole paragraphs. A new heading starts a new
 * chunk, so a chunk stays within one section. Blocks under 4 words (running headers, page numbers)
 * are dropped. A single long block (a table) is kept whole rather than cut mid-row.
 */
export function chunkPages(pages: string[], maxWords = 300): PageChunk[] {
  const out: PageChunk[] = [];
  let section = "";
  let cur: { page: number; blocks: string[]; n: number } | null = null;
  const flush = () => {
    if (cur) out.push({ page: cur.page, section, text: cur.blocks.join("\n\n") });
    cur = null;
  };
  pages.forEach((md, i) => {
    for (const block of md.split(/\n\s*\n/).map((b) => b.trim())) {
      if (/^#{1,6}\s/.test(block)) {
        flush();
        section = block.replace(/^#+\s*/, "").split("\n")[0].trim();
        continue;
      }
      const n = words(block);
      if (n < 4) continue;
      if (cur && cur.n + n > maxWords) flush();
      cur ??= { page: i + 1, blocks: [], n: 0 };
      cur.blocks.push(block);
      cur.n += n;
    }
  });
  flush();
  return out;
}
