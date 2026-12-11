import type { GuidelineChunk } from "./guidelines";

// Checks that a model claim is backed by a guideline sentence. Guideline text arrives as markdown + HTML + LaTeX:
// clean strips formatting and reference marks only. Digits, decimal points, comparison signs, % and units stay, so
// "<" never matches ">" and "18" never matches "1.8".
export const clean = (s: string) =>
  s
    .replace(/\$\^\{[^}]*\}\$|\$\^\w+\$|<sup>.*?<\/sup>/g, "")
    .replace(/\$([^$]{1,40})\$/g, (_, m: string) => m.replace(/\\geq?/g, "≥").replace(/\\leq?/g, "≤").replace(/\^\\circ/g, "°").replace(/[_{}\\]/g, ""))
    .replace(/<\/?[a-z][^>]*>/g, " ")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/&nbsp;/g, " ")
    .replace(/\*+|_{2,}/g, "")
    .replace(/[‐‑‒–—−]/g, "-").replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
    .replace(/\s+/g, " ")
    .trim();

/** The span of cleaned `text` equal to cleaned `quote` (case-insensitive), never starting or ending inside a word or number. */
export function findSpan(text: string, quote: string): string | undefined {
  const c = clean(quote);
  if (!c) return undefined;
  const q = c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/([<>≤≥]) ?/g, "$1 ?"); // "<1.8" = "< 1.8"
  // Bound only word/number edges: a quote ending "1.51)." may be followed by a bare reference number ("...1.51).34").
  const pre = /^[\p{L}\p{N}]/u.test(c) ? "(?<![\\p{L}\\p{N}]|\\p{N}[.,])" : "";
  const post = /[\p{L}\p{N}]$/u.test(c) ? "(?![\\p{L}\\p{N}]|[.,]\\p{N})" : /\p{N}[.,]$/u.test(c) ? "(?!\\p{N})" : "";
  return new RegExp(pre + q + post, "iu").exec(clean(text))?.[0];
}

/**
 * Finds a sentence-sized quote (6+ words) verbatim in the cited passage, else in any of `docs` (the model sometimes
 * names a neighbouring chunk). Returns the real passage span and the passage it was found in.
 */
export function locateQuote(quote: string, docs: GuidelineChunk[], citedId?: string): { span: string; doc: GuidelineChunk } | undefined {
  if (clean(quote).split(" ").filter((w) => /[\p{L}\p{N}]/u.test(w)).length < 6) return undefined;
  for (const doc of [docs.find((d) => d.id === citedId), ...docs]) {
    const span = doc && findSpan(doc.text, quote);
    if (span) return { span, doc };
  }
}

// Terms a summary may only use if the quote has them too: numbers with their unit or comparison sign, comparison and
// derived-figure wording, drug and intervention names.
// ponytail: drug names are matched by suffix and a short list; extend DRUG when a guideline names one it misses.
const NUM = /(?:[<>≤≥] ?)?(?<![\p{L}\p{N}.])\d+(?:[.,]\d+)?(?: ?(?:%|mg|mcg|µg|g|mmol\/L|mL\/min|mm|h|hours?|days?|weeks?|months?|years?)(?![\p{L}]))?/giu;
const CMP = /\b(?:(?:less|more|greater|fewer|lower|higher) than|at (?:least|most)|below|above|up to|within|relative risk|absolute risk|RRR|ARR|NNT|number needed)\b/gi;
const DRUG = /\b(?:\w+(?:grel|statin|parin|xaban|gatran|mab|pril|sartan|olol|mibe|plase|flozin|glutide|rudin)|ASA|aspirin|DAPT|P2Y12|PCSK9|PCI|CABG|fibrinolysis|angiography|warfarin|fondaparinux|nitroglycerin|beta[- ]blockers?|ACE inhibitors?)\b/gi;

/** True if every number, comparison, derived figure and drug/intervention name in `summary` also appears in `span`. */
export function summaryFits(summary: string, span: string): boolean {
  const s = clean(summary);
  return [NUM, CMP, DRUG].every((re) => [...s.matchAll(re)].every((m) => findSpan(span, m[0]) !== undefined));
}
