import type { CitedText } from "@/shared/types";
import type { GuidelineChunk } from "./retrieve";

/** Chat with documents= so the answer carries native citations, mapped to CitedText. */
export async function generateCited(prompt: string, docs: GuidelineChunk[]): Promise<CitedText[]> {
  throw new Error(`not implemented: generateCited (${prompt.length} chars, ${docs.length} docs)`);
}
