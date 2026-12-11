import type { Citation, CitedText } from "@/shared/types";
import { co, responseText, withBackoff } from "@/backend/cohere/client";
import { config } from "@/backend/config";
import type { GuidelineChunk } from "./retrieve";

const SYSTEM = `You answer clinicians' questions using only the guideline documents provided.
Write each point as its own line starting with "- ": one claim per point, short and specific. No preamble, no headings, no bold.
Include only points the documents directly support. Leave out anything they do not cover: never answer from general
knowledge, and never write a point saying the documents do not cover something.`;

/**
 * Chat with documents= so the answer carries Cohere's native citations. Returns one CitedText per
 * "- " line, each with the citations whose span starts on that line.
 * not backed by a guideline: callers should show it as such or drop it.
 */
export async function generateCited(prompt: string, docs: GuidelineChunk[]): Promise<CitedText[]> {
  const byId = new Map(docs.map((d) => [d.id, d]));
  const res = await withBackoff(() =>
    co.chat(
      {
        model: config.chatModel,
        temperature: 0.2,
        messages: [
          { role: "system", content: SYSTEM },
          { role: "user", content: prompt },
        ],
        documents: docs.map((d) => ({ id: d.id, data: { title: `${d.source}, ${d.section} (p. ${d.page})`, snippet: d.text } })),
      },
      { timeoutInSeconds: 60 },
    ),
  );
  const text = responseText(res.message.content);
  return toCitedLines(
    text,
    (res.message.citations ?? []).flatMap((c) =>
      (c.sources ?? []).flatMap((s) => {
        const d = s.type === "document" && s.id ? byId.get(s.id) : undefined;
        return d && c.start !== undefined ? [{ start: c.start, citation: { text: c.text ?? "", sourceId: d.id, source: `${d.source}, p. ${d.page}`, passage: d.text } }] : [];
      }),
    ),
  );
}

/** Splits the answer into lines and gives each line the citations that start on it. */
export function toCitedLines(text: string, cites: { start: number; citation: Citation }[]): CitedText[] {
  const out: CitedText[] = [];
  let offset = 0;
  for (const line of text.split("\n")) {
    const end = offset + line.length;
    const body = line.replace(/^\s*(?:[-*•]|\d+\.)\s+/, "").trim();
    if (body) out.push({ text: body, citations: cites.filter((c) => c.start >= offset && c.start < end).map((c) => c.citation) });
    offset = end + 1;
  }
  return out;
}
