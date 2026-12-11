import { z } from "zod";
import type { CitedText, Patient, TreatmentItem } from "@/shared/types";
import { config } from "@/backend/config";
import { riskLevel } from "@/shared/risk";
import { co, responseText, withBackoff } from "@/backend/cohere/client";
import { retrieve, type GuidelineChunk } from "./retrieve";
import { findSpan, locateQuote, summaryFits } from "./verify";

// One retrieval per topic so each treatment class gets its own passages; a single query ranks one class first.
// Recommendation queries find what to give; trial queries find the passages that report outcome benefit.
const TOPICS = [
  "recommended dual antiplatelet therapy ASA and P2Y12 inhibitor for NSTEMI acute coronary syndrome",
  "ticagrelor or prasugrel versus clopidogrel trial reduced cardiovascular death, myocardial infarction or stroke",
  "early invasive strategy coronary angiography and PCI in NSTEMI reduced death or reinfarction",
  "high-intensity statin, ezetimibe, PCSK9 inhibitor and other secondary prevention medications after myocardial infarction",
  "bleeding risk, chronic kidney disease, age and dose adjustment of antithrombotic therapy",
];

const Claim = z.object({ summary: z.string(), source: z.string(), quote: z.string() });
const Item = z.object({ drug: z.string(), treatment: Claim, benefit: Claim.nullable(), caution: Claim.nullable() });
const { $schema, ...JSON_SCHEMA } = z.toJSONSchema(z.object({ treatments: z.array(Item) })); // Cohere rejects $schema
void $schema;

const SYSTEM = `You propose guideline treatment options that would apply if acute MI / ACS is confirmed in a hospital patient. Use only the documents provided.
Each option has drug (the drug or intervention name exactly as the treatment quote writes it, e.g. "ticagrelor", "high-intensity statin") and three claims.
Each claim has: summary (one short sentence for a clinician), source (the id of the document) and quote (one full sentence of at least 6 words copied word for word from that document, never a table cell or heading).
The summary restates its quote: keep every condition from the quote (who, when, unless, if), and never add a drug, dose, number, comparison or timing the quote does not contain. Never compute a figure (relative risk reduction, NNT).
- treatment: a sentence recommending the drug or intervention, naming it.
- benefit: a sentence reporting an outcome benefit of this drug (e.g. fewer deaths, reinfarctions or strokes in a named trial) that names the drug. Search every document. null if none.
- caution: a caution for this drug that matters for this patient (e.g. bleeding risk, age, renal function). null if none.
Give one option per class the documents recommend (antiplatelet therapy, invasive strategy, lipid lowering, other secondary prevention), up to 6, most important first. Skip recommendations for another setting (e.g. STEMI-only or post-fibrinolysis when there is no ST elevation).`;

/**
 * Guideline options that would apply if MI/ACS is confirmed (show TREATMENT_PLAN_HEADER above them). Empty for a
 * low-risk (or unscored) patient, with no Cohere call, or when nothing verified. Throws if the model call fails twice, so callers can keep a previous plan.
 */
export async function proposeTreatment(patient: Patient): Promise<TreatmentItem[]> {
  if (!patient.model || riskLevel(patient.model.probability) === "low") return [];
  const docs = new Map<string, GuidelineChunk>();
  for (const batch of await Promise.all(TOPICS.map((t) => retrieve(t, 3)))) for (const d of batch) docs.set(d.id, d);
  const prompt = `Patient: ${patient.age ?? "unknown age"} ${patient.sex ?? ""}, admitted for ${patient.admissionReason || "unknown reason"}.
Findings: ${JSON.stringify(patient.features)}
MI is suspected, not confirmed.

Documents:
${[...docs.values()].map((d) => `<document id="${d.id}" title="${d.source}, p. ${d.page}">\n${d.text}\n</document>`).join("\n")}`;
  for (let attempt = 1; ; attempt++) {
    try {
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
      const { treatments } = z.object({ treatments: z.array(z.unknown()) }).parse(JSON.parse(responseText(res.message.content)));
      return verify(treatments, [...docs.values()]);
    } catch (e) {
      // Timeouts (CohereTimeoutError is not a CohereError), network errors, 5xx, malformed JSON: retry once, then throw.
      // Returning [] here would read as "nothing verified".
      if (attempt >= 2) throw new Error("treatment plan: model call failed twice", { cause: e });
    }
  }
}

/**
 * Keeps an option only if its treatment claim verifies and names the drug. A benefit must also name the drug (not just as
 * the comparator), else it is dropped. A caution that fails drops the whole option, so a missing caution never reads as
 * "none". A claim verifies if its quote is found in a passage and its summary adds nothing the quote lacks (summaryFits).
 */
export function verify(raw: unknown[], docs: GuidelineChunk[]): TreatmentItem[] {
  const cite = (c: z.infer<typeof Claim>): CitedText | null => {
    const found = locateQuote(c.quote, docs, c.source);
    if (!found || !summaryFits(c.summary, found.span)) return null;
    const { span, doc } = found;
    return { text: c.summary.trim(), citations: [{ text: span, sourceId: doc.id, source: `${doc.source}, p. ${doc.page}`, passage: doc.text }] };
  };
  // ponytail: comparator wording is a word list. A drug named only as the comparator ("bivalirudin over UFH",
  // "ticagrelor compared with clopidogrel") is not the one recommended or the one with the benefit.
  const asComparator = /\b(?:compared (?:with|to)|versus|vs|over|than|instead of|in addition to|on top of)\b\.?[^;,.)]*/gi;
  const strip = (s: string) => s.replace(asComparator, "");
  const names = (c: CitedText, drug: string) => findSpan(strip(c.text), drug) && findSpan(strip(c.citations[0].text), drug);
  return raw.flatMap((r) => {
    const p = Item.safeParse(r);
    if (!p.success) return [];
    const { drug } = p.data;
    const treatment = cite(p.data.treatment);
    if (!treatment || !names(treatment, drug)) return [];
    const caution = p.data.caution && cite(p.data.caution);
    if (p.data.caution && !caution) return [];
    const benefit = p.data.benefit && cite(p.data.benefit);
    const named = benefit && findSpan(strip(benefit.citations[0].text), drug);
    return [{ treatment, benefit: named ? benefit : null, caution }];
  });
}
