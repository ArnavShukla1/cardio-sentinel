import { z } from "zod";
import type { Analysis, CitedText, Driver, Patient } from "@/shared/types";
import { config } from "@/backend/config";
import { co, responseText, withBackoff } from "@/backend/cohere/client";
import { retrieve, type GuidelineChunk } from "./retrieve";
import { clean, locateQuote, summaryFits } from "./verify";

const driverText = (d: Driver) => `${d.feature.replace(/_/g, " ")}: ${d.value ?? "not measured"}`;

// An unmeasured or imputed value is not a finding: listing it under "down" would let the skeptic
// section argue from an absence nobody recorded.
function split(p: Patient) {
  const imputed = new Set(p.model?.imputedFields ?? []);
  const unmeasured = (d: Driver) => d.value === null || imputed.has(d.feature);
  const drivers = p.model?.topDrivers ?? [];
  const measured = drivers.filter((d) => !unmeasured(d));
  return { up: measured.filter((d) => d.shap > 0), down: measured.filter((d) => d.shap < 0), unmeasured: drivers.filter(unmeasured) };
}

/** The only strings a point may cite as its patient finding: measured driver lines and the admission reason. */
export const allowedFindings = (p: Patient): string[] => {
  const { up, down } = split(p);
  return [...[...up, ...down].map(driverText), p.admissionReason].filter(Boolean);
};

/** The patient record every section sees. Built generically so the feature schema can change. */
export function patientFacts(p: Patient): string {
  const { up, down, unmeasured } = split(p);
  const list = (ds: Driver[]) => ds.map((d) => `- ${driverText(d)}`).join("\n") || "- none";
  return [
    `Patient: ${p.age ?? "unknown age"}, ${p.sex ?? "sex unknown"}. Admitted for: ${p.admissionReason || "not stated"}.`,
    `Findings pushing the MI model's estimate up:\n${list(up)}`,
    `Findings pushing it down:\n${list(down)}`,
    `Not measured (no finding either way): ${unmeasured.map((d) => d.feature.replace(/_/g, " ")).join(", ") || "none"}`,
    `Extracted data: ${JSON.stringify(p.features)}`,
  ].join("\n\n");
}

const Point = z.object({ summary: z.string(), finding: z.string().nullable(), source: z.string(), quote: z.string() });
const { $schema, ...JSON_SCHEMA } = z.toJSONSchema(z.object({ points: z.array(Point) })); // Cohere rejects $schema
void $schema;

const SYSTEM = `You explain a hospital patient's suspected myocardial infarction using only the guideline documents and the patient record given.
Return up to 4 points. Each point has:
- summary: one short sentence for a clinician saying what the guideline says. Keep every condition from the quote; never add a number, drug, comparison or timing the quote does not contain.
- quote: one full sentence of at least 6 words copied word for word from the document, never a table cell or heading.
- source: the id of that document.
- finding: the patient finding this applies to: exactly one line from the "pushing up" or "pushing down" lists (without the "- "), or the admitted-for reason, copied word for word; null only if the point needs no finding.
Never state a patient finding that is not in the record, and never interpret one (do not call a finding normal, abnormal or ischemic unless the record says so).
The MI model is diagnostic (is this an MI now), not prognostic.`;

/**
 * One verified point: the guideline summary must fit a verbatim guideline sentence (verify.ts), and the patient
 * finding must equal one of `findings` (allowedFindings), so the model can't restate, invent or cite an unmeasured,
 * denied or not-measured item. Shown as the summary
 * plus the finding, with the guideline sentence as the citation beneath.
 */
export function verifyPoints(raw: unknown[], docs: GuidelineChunk[], findings: string[], needFinding: boolean): CitedText[] {
  const ok = new Set(findings.map((f) => clean(f).toLowerCase()));
  return raw.flatMap((r) => {
    const p = Point.safeParse(r);
    if (!p.success) return [];
    const { summary, finding, source, quote } = p.data;
    const found = locateQuote(quote, docs, source);
    if (!found || !summaryFits(summary, found.span)) return [];
    if (finding ? !ok.has(clean(finding).toLowerCase()) : needFinding) return [];
    const { span, doc } = found;
    return [{ text: finding ? `${summary.trim()} Patient: ${finding.trim()}` : summary.trim(), citations: [{ text: span, sourceId: doc.id, source: `${doc.source}, p. ${doc.page}`, passage: doc.text }] }];
  });
}

/**
 * Builds whyMi, whyNotMi and actions (next steps only; drugs are the treatment plan's): one retrieval and one
 * JSON answer per section, in parallel. A failed section is retried once; if any section still fails this throws, so
 * the caller keeps the previous analysis rather than showing a failure as "nothing found". An empty section means
 * nothing verified. nextTest is left to the caller (model/nextTest.ts).
 */
export async function analyze(p: Patient): Promise<Analysis> {
  let failed = 0;
  const record = patientFacts(p);
  const allowed = allowedFindings(p);
  const findings = (p.model?.topDrivers ?? []).map(driverText).join("; ");
  const section = async (query: string, ask: string, needFinding: boolean): Promise<CitedText[]> => {
    const docs = await retrieve(query, 6); // retrieval errors (no index) are not retried: they fail the analysis
    const prompt = `${ask}

Patient record:
${record}

Documents:
${docs.map((d) => `<document id="${d.id}" title="${d.source}, p. ${d.page}">\n${d.text}\n</document>`).join("\n")}`;
    for (let attempt = 1; attempt <= 2; attempt++) {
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
        const { points } = z.object({ points: z.array(z.unknown()) }).parse(JSON.parse(responseText(res.message.content)));
        return verifyPoints(points, docs, allowed, needFinding);
      } catch (e) {
        // Timeouts (CohereTimeoutError is not a CohereError), network errors, 5xx, malformed JSON.
        console.error(`analyze ${p.id}: section failed (attempt ${attempt}): ${e instanceof Error ? e.message.split("\n")[0] : e}`);
      }
    }
    failed++;
    return [];
  };
  const [whyMi, whyNotMi, actions] = await Promise.all([
    section(
      `Diagnostic criteria for acute myocardial infarction: troponin rise and fall, ischemic ECG changes, symptoms. ${findings}`,
      "Which guideline criteria for acute myocardial infarction does this patient's record meet?",
      true,
    ),
    section(
      `Myocardial injury without infarction, non-ischemic and chronic causes of elevated troponin, type 2 MI. ${findings}. ${p.admissionReason}`,
      "Be the skeptic: which guideline-described causes of these findings other than acute myocardial infarction (myocardial injury, type 2 MI, chronic conditions) fit this patient's record?",
      true,
    ),
    section(
      `Evaluation of suspected myocardial infarction: serial troponin testing, repeat ECG, echocardiography, monitoring, cardiology consultation. ${findings}`,
      "What diagnostic next steps do the guidelines recommend for this patient now (tests, repeat measurements, monitoring, consultation)? No drug treatment.",
      false,
    ),
  ]);
  if (failed) throw new Error(`analyze ${p.id}: ${failed} section(s) failed`);
  return { whyMi, whyNotMi, nextTest: null, actions, generatedAt: new Date().toISOString() };
}
