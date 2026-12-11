import { CohereClientV2, CohereError } from "cohere-ai";

export const co = new CohereClientV2({ token: process.env.CO_API_KEY });

/** Retry HTTP 429 with exponential backoff (1s, 2s, 4s, 8s). Wrap every Cohere call in this. */
export async function withBackoff<T>(fn: () => Promise<T>, retries = 4): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (e) {
      if (!(e instanceof CohereError && e.statusCode === 429) || attempt >= retries) throw e;
      await new Promise((r) => setTimeout(r, 2 ** attempt * 1000));
    }
  }
}

/** Joins the text blocks of a chat response, skipping thinking blocks. */
export function responseText(content: { type: string; text?: string }[] | undefined): string {
  return (content ?? []).flatMap((c) => (c.type === "text" && c.text ? [c.text] : [])).join("");
}
