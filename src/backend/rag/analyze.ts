import type { Analysis, CitedText, Driver, Patient } from "@/shared/types";
import { generateCited } from "./generate";
import { retrieve } from "./retrieve";

const driverText = (d: Driver) => `${d.feature.replace(/_/g, " ")}: ${d.value ?? "not measured"}`;

/** The patient record every section sees. Built generically so the feature schema can change. */
export function patientFacts(p: Patient): string {
  // An unmeasured or imputed value is not a finding: listing it under "down" would let the skeptic
  // section argue from an absence nobody recorded.
  const imputed = new Set(p.model?.imputedFields ?? []);
  const unmeasured = (d: Driver) => d.value === null || imputed.has(d.feature);
  const drivers = p.model?.topDrivers ?? [];
  const measured = drivers.filter((d) => !unmeasured(d));
  const list = (ds: Driver[]) => ds.map((d) => `- ${driverText(d)}`).join("\n") || "- none";
  return [
    `Patient: ${p.age ?? "unknown age"}, ${p.sex ?? "sex unknown"}. Admitted for: ${p.admissionReason || "not stated"}.`,
    `Findings pushing the MI model's estimate up:\n${list(measured.filter((d) => d.shap > 0))}`,
    `Findings pushing it down:\n${list(measured.filter((d) => d.shap < 0))}`,
    `Not measured (no finding either way): ${drivers.filter(unmeasured).map((d) => d.feature.replace(/_/g, " ")).join(", ") || "none"}`,
    `Extracted data: ${JSON.stringify(p.features)}`,
  ].join("\n\n");
}

const PATIENT_DOC = "patient";

/**
 * How much of the line's own reasoning a guideline backs: guideline-cited characters over the characters
 * that are not just restated patient facts. A line that copies the findings and adds one cited phrase
 * ("…confirms type 1 MI per CCS-AMI criteria") scores low, because the inference is the uncited part.
 */
export function guidelineShare(l: CitedText): number {
  const mark = (guideline: boolean) => {
    const m = new Array<boolean>(l.text.length).fill(false);
    for (const c of l.citations.filter((c) => (c.sourceId !== PATIENT_DOC) === guideline)) {
      const at = c.text ? l.text.indexOf(c.text) : -1;
      for (let i = at; at >= 0 && i < at + c.text.length; i++) m[i] = true;
    }
    return m;
  };
  const g = mark(true);
  const pt = mark(false);
  const own = g.filter((_, i) => !pt[i] || g[i]).length; // characters that aren't only patient facts
  return own ? g.filter(Boolean).length / own : 0;
}

/** Keeps lines whose reasoning is mostly guideline-cited; patient citations are not shown. */
export function guidelineBacked(lines: CitedText[], minShare = 0.7): CitedText[] {
  return lines
    .filter((l) => guidelineShare(l) >= minShare)
    .map((l) => ({ ...l, citations: l.citations.filter((c) => c.sourceId !== PATIENT_DOC) }));
}

const RULES = `Use only the patient record and the guideline documents. Write 3 to 5 points about this patient.
Each point states what a guideline says and names the matching finding from the record, in the guideline's own words.
Do not assume any finding that is not in the patient record. Do not state any number that is not in the documents.
The MI model is diagnostic (is this an MI now), not prognostic.`;

/**
 * Builds whyMi, whyNotMi and actions: one guideline retrieval and one cited answer per section, in
 * parallel. The patient record goes in as a document, not in the prompt: with patient facts in the
 * prompt, Cohere's grounded chat mostly fails with 422 NO_VALID_RESPONSE_GENERATED.
 * nextTest is left for the counterfactual step.
 */
export async function analyze(p: Patient): Promise<Analysis> {
  let failed = 0;
  const record = { id: PATIENT_DOC, source: "Patient record", url: "", audience: "clinician" as const, page: 0, section: "", text: patientFacts(p) };
  const findings = (p.model?.topDrivers ?? []).map(driverText).join("; ");
  const section = async (query: string, ask: string): Promise<CitedText[]> => {
    // Any failure (422, timeout, network) is retried once, then this section is empty and the others
    // still show. An answer with nothing guideline-backed is not retried: empty is the honest result
    // when the index doesn't cover the question, and resampling until something cites invites weak citations.
    // Retrieval errors (no index, model mismatch) are not retried: they throw and fail the analysis.
    const docs = [record, ...(await retrieve(query))];
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return guidelineBacked(await generateCited(`${ask}\n${RULES}`, docs));
      } catch (e) {
        console.error(`analyze ${p.id}: section failed (attempt ${attempt + 1}): ${e instanceof Error ? e.message.split("\n")[0] : e}`);
      }
    }
    failed++;
    return [];
  };
  const [whyMi, whyNotMi, actions] = await Promise.all([
    section(
      `Diagnostic criteria for acute myocardial infarction: troponin rise and fall, ischemic ECG changes, symptoms. ${findings}`,
      "Which guideline criteria for acute myocardial infarction does this patient meet? For each, state the criterion and the matching finding.",
    ),
    section(
      `Myocardial injury without infarction, non-ischemic and chronic causes of elevated troponin, type 2 MI. ${findings}. ${p.admissionReason}`,
      "Be the skeptic. Which guideline-described causes of these findings other than acute myocardial infarction (for example myocardial injury, type 2 MI, chronic conditions) fit this patient's record? For each, state what the guideline says and the matching finding.",
    ),
    section(
      `Initial management of suspected acute coronary syndrome or myocardial infarction: invasive strategy, antiplatelet therapy, monitoring. ${findings}`,
      "What are the recommended next actions for this patient now? STEMI-pathway treatments (primary PCI timelines, fibrinolysis) apply only if the record shows ST elevation or a STEMI equivalent such as new LBBB.",
    ),
  ]);
  // All three failing would otherwise look like "nothing to report"; patient.analysis stays as it was.
  // ponytail: one or two failed sections still show as empty; add a per-section failed flag to Analysis if the UI needs it.
  if (failed === 3) throw new Error(`analyze ${p.id}: every section failed`);
  return { whyMi, whyNotMi, nextTest: null, actions, generatedAt: new Date().toISOString() };
}
