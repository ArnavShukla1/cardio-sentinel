import { z } from "zod";
import type { CitedText, Patient, TreatmentItem } from "@/shared/types";
import { config } from "@/backend/config";
import { co, responseText, withBackoff } from "@/backend/cohere/client";
import { retrieve, type GuidelineChunk } from "./retrieve";

// One retrieval per topic so each treatment class gets its own passages; a single query ranks one class first.
// Recommendation queries find what to give; trial queries find the passages that report outcome benefit.
const TOPICS = [
  "recommended dual antiplatelet therapy ASA and P2Y12 inhibitor for NSTEMI acute coronary syndrome",
  "ticagrelor or prasugrel versus clopidogrel trial reduced cardiovascular death, myocardial infarction or stroke",
  "early invasive strategy coronary angiography and PCI in NSTEMI reduced death or reinfarction",
  "high-intensity statin, ezetimibe, PCSK9 inhibitor and other secondary prevention medications after myocardial infarction",
  "bleeding risk, chronic kidney disease, age and dose adjustment of antithrombotic therapy",
];

// Each claim carries the document id and a verbatim quote; claims whose quote is not in that document are dropped.
const Claim = z.object({ text: z.string(), source: z.string(), quote: z.string() });
const Plan = z.object({
  treatments: z.array(z.object({ treatment: Claim, benefit: Claim.nullable(), caution: Claim.nullable() })),
});
type Plan = z.infer<typeof Plan>;
const { $schema, ...JSON_SCHEMA } = z.toJSONSchema(Plan); // Cohere rejects $schema
void $schema;

const SYSTEM = `You propose guideline-based treatments for a hospital patient using only the documents provided.
Each claim has: text (your short statement), source (the id of the document it comes from) and quote (one sentence or table cell copied word for word from that document that supports the text).
The text restates its quote for this patient: never add a drug name, dose, timing or number that the quote does not contain.
- treatment: the drug and dose, or intervention, and when the document says it applies.
- benefit: the outcome benefit the documents report for it (e.g. fewer deaths, reinfarctions or strokes in a named trial). Search every document for trial results on that drug or strategy, not only the one recommending it. Give numbers only if the quote contains them. null if no document reports an outcome benefit for it.
- caution: a caution the documents state that matters for this patient (e.g. bleeding risk, age, renal function). null if none.
Never estimate a benefit or risk reduction yourself. Up to 6 treatments, most important first.`;

/** Guideline-based treatment options with cited benefit and caution. Empty below the alert threshold. */
export async function proposeTreatment(patient: Patient): Promise<TreatmentItem[]> {
  if (!patient.model || patient.model.probability < config.alertThreshold) return [];
  const docs = new Map<string, GuidelineChunk>();
  for (const batch of await Promise.all(TOPICS.map((t) => retrieve(t, 3)))) for (const d of batch) docs.set(d.id, d);
  const prompt = `Patient: ${patient.age ?? "unknown age"} ${patient.sex ?? ""}, admitted for ${patient.admissionReason || "unknown reason"}.
Findings: ${JSON.stringify(patient.features)}
A diagnostic model puts the probability that MI is present now at ${patient.model.probability.toFixed(2)}. It says nothing about treatment benefit.

Documents:
${[...docs.values()].map((d) => `<document id="${d.id}" title="${d.source}, p. ${d.page}">\n${d.text}\n</document>`).join("\n")}`;
  const res = await withBackoff(() =>
    co.chat(
      {
        model: config.chatModel,
        temperature: 0,
        messages: [
          { role: "system", content: SYSTEM },
          { role: "user", content: prompt },
        ],
        responseFormat: { type: "json_object", jsonSchema: JSON_SCHEMA },
      },
      { timeoutInSeconds: 90 },
    ),
  );
  return verify(Plan.parse(JSON.parse(responseText(res.message.content))), docs);
}

// Compare letters and digits only, so whitespace, punctuation, markdown, HTML table tags and reference superscripts don't matter.
const norm = (s: string) =>
  s.replace(/\$\^\{[^}]*\}\$|<[^>]+>|&\w+;/g, " ").toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * Keeps a claim only if its quote is verbatim in a retrieved passage: the cited one, else any (the model sometimes
 * names a neighbouring chunk). A treatment without a verified claim is dropped.
 */
export function verify(plan: Plan, docs: Map<string, GuidelineChunk>): TreatmentItem[] {
  const cite = (c: z.infer<typeof Claim> | null): CitedText | null => {
    const q = c ? norm(c.quote) : "";
    if (!c || q.length < 10) return null;
    const has = (d?: GuidelineChunk) => !!d && norm(d.text).includes(q);
    const d = [docs.get(c.source), ...docs.values()].find(has);
    if (!d) return null;
    // Citation.text holds the verified guideline quote here, not a span of the answer: it is what backs the claim.
    return { text: c.text, citations: [{ text: c.quote, sourceId: d.id, source: `${d.source}, p. ${d.page}`, passage: d.text }] };
  };
  return plan.treatments.flatMap((t) => {
    const treatment = cite(t.treatment);
    return treatment ? [{ treatment, benefit: cite(t.benefit), caution: cite(t.caution) }] : [];
  });
}
