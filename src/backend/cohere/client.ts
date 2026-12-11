import { CohereClientV2 } from "cohere-ai";

export const co = new CohereClientV2({ token: process.env.CO_API_KEY });

/** Retry HTTP 429 with exponential backoff. Wrap every Cohere call in this. */
export async function withBackoff<T>(fn: () => Promise<T>): Promise<T> {
  // TODO: catch TooManyRequestsError, sleep 2 ** attempt seconds, retry.
  return fn();
}
