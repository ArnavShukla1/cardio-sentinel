/**
 * Simple rule, no model or LLM: crushing chest pain, pain spreading to arm or jaw,
 * severe shortness of breath. A hit alerts the nurse immediately.
 * Runs on the English text (after translation). A negated mention ("no chest pain") does not count.
 */
const RED_FLAGS: { name: string; pattern: RegExp }[] = [
  {
    name: "crushing chest pain",
    pattern:
      /\b(?:crushing|squeezing|severe|heavy|tight|terrible|worst|unbearable)\b[^.;!?]{0,30}\bchest\b|\bchest\b[^.;!?]{0,30}\b(?:crushing|squeezing|elephant|vice|vise|heavy weight)\b|\belephant\b[^.;!?]{0,30}\bchest\b/i,
  },
  {
    name: "pain spreading to arm or jaw",
    pattern:
      /\b(?:pain|ache|aching|pressure|discomfort|tightness|hurts?|hurting)\b[^.;!?]{0,40}\b(?:spread\w*|radiat\w*|going|goes|moving|moves|travel\w*|shoot\w*)\b[^.;!?]{0,25}\b(?:arm|arms|jaw|shoulder|neck)\b/i,
  },
  {
    name: "severe shortness of breath",
    pattern:
      /\b(?:can'?t|cannot|can not|unable to|struggling to|hard to)\s+(?:breathe|breath|catch my breath)\b|\b(?:severe|extreme|very|really)\s+(?:short(?:ness)?\s+of\s+breath|breathless\w*)\b|\bgasping\b/i,
  },
];

const NEGATION = /\b(?:no|not|denies|denied|deny|without|never|none)\b[^.;!?,]{0,25}$/i;

/** The red flags found in the text, in a stable order. Empty when there are none. */
export function redFlagsIn(englishText: string): string[] {
  const hits: string[] = [];
  for (const { name, pattern } of RED_FLAGS) {
    const re = new RegExp(pattern.source, "gi");
    for (let m = re.exec(englishText); m; m = re.exec(englishText)) {
      const before = englishText.slice(0, m.index);
      if (!NEGATION.test(before)) {
        hits.push(name);
        break;
      }
    }
  }
  return hits;
}

export function hasRedFlag(englishText: string): boolean {
  return redFlagsIn(englishText).length > 0;
}
