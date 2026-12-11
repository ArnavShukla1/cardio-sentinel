export interface PageChunk {
  page: number; // 1-based page the chunk starts on
  section: string; // nearest heading above it
  text: string;
}

const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

// Back matter and the French abstract: not clinical guidance, and they crowd out real passages.
const SKIP = /^(references|résumé|acknowledge?ments|funding sources?|disclosures?|ethics statement|patient consent|supplementary material)$/i;

/**
 * A block's heading, or null. Markdown headings count; so does a block that is one short **bold** line,
 * except labels ("RECOMMENDATION", "Practical tips:") which stay in the text they introduce.
 */
function headingOf(block: string): string | null {
  const first = block.split("\n")[0].trim();
  const md = /^#{1,6}\s+(.+)$/.exec(first);
  if (md) return md[1].replace(/\*\*/g, "").trim();
  const bold = block === first ? /^\*\*([^*]+)\*\*$/.exec(first) : null;
  if (!bold) return null;
  const h = bold[1].trim();
  return /:$/.test(h) || !/[a-z]/.test(h) || words(h) > 12 ? null : h;
}

/**
 * Splits parsed markdown pages into ~maxWords chunks of whole paragraphs. A heading starts a new chunk,
 * so a chunk stays within one section. Running headers (plain lines repeated on many pages) and page
 * numbers are removed; short blocks are kept, since list items like "Active cancer" are content.
 * A single long block (a table) is kept whole rather than cut mid-row.
 */
export function chunkPages(pages: string[], maxWords = 300): PageChunk[] {
  const seen = new Map<string, number>();
  for (const md of pages) for (const l of new Set(md.split("\n").map((s) => s.trim()))) seen.set(l, (seen.get(l) ?? 0) + 1);
  const repeats = Math.max(3, pages.length / 4);
  const runningHeader = (l: string) =>
    /^\d+$/.test(l) || (l !== "" && seen.get(l)! >= repeats && words(l) <= 10 && !/^(#|\*\*|[-*•]\s|\d+\.\s|<)/.test(l));

  const out: PageChunk[] = [];
  let section = "";
  let skipping = false;
  let cur: { page: number; blocks: string[]; n: number } | null = null;
  const flush = () => {
    if (cur) out.push({ page: cur.page, section, text: cur.blocks.join("\n\n") });
    cur = null;
  };
  const add = (block: string, page: number) => {
    const n = words(block);
    if (!n || skipping) return;
    if (cur && cur.n + n > maxWords) flush();
    cur ??= { page, blocks: [], n: 0 };
    cur.blocks.push(block);
    cur.n += n;
  };
  pages.forEach((md, i) => {
    const clean = md.split("\n").filter((l) => !runningHeader(l.trim())).join("\n");
    for (const block of clean.split(/\n\s*\n/).map((b) => b.trim())) {
      const h = headingOf(block);
      if (h === null) {
        add(block, i + 1);
        continue;
      }
      flush();
      section = h;
      skipping = SKIP.test(h.replace(/[.:]$/, ""));
      add(block.split("\n").slice(1).join("\n").trim(), i + 1); // body text run on under the heading
    }
  });
  flush();
  return out;
}
