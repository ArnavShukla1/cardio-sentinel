import type { Analysis, CitedText, Driver, Patient } from "@/shared/types";
import { generateCited } from "./generate";
import { retrieve } from "./retrieve";

const driverText = (d: Driver) => `${d.feature.replace(/_/g, " ")}: ${d.value ?? "not measured"}`;

/** The patient record every section sees. Built generically so the feature schema can change. */
export function patientFacts(p: Patient): string {
  const drivers = p.model?.topDrivers ?? [];
  const list = (ds: Driver[]) => ds.map((d) => `- ${driverText(d)}`).join("\n") || "- none";
  return [
    `Patient: ${p.age ?? "unknown age"}, ${p.sex ?? "sex unknown"}. Admitted for: ${p.admissionReason || "not stated"}.`,
    `Findings pushing the MI model's estimate up:\n${list(drivers.filter((d) => d.shap > 0))}`,
    `Findings pushing it down:\n${list(drivers.filter((d) => d.shap < 0))}`,
    `Extracted data: ${JSON.stringify(p.features)}`,
  ].join("\n\n");
}

const PATIENT_DOC = "patient";

/** Share of the line's characters inside a cited span (patient record or guideline). */
export function citedShare(l: CitedText): number {
  const covered = new Array<boolean>(l.text.length).fill(false);
  for (const c of l.citations) {
    const at = c.text ? l.text.indexOf(c.text) : -1;
    for (let i = at; at >= 0 && i < at + c.text.length; i++) covered[i] = true;
  }
  return l.text.length ? covered.filter(Boolean).length / l.text.length : 0;
}

/**
 * Keeps a line only if it cites a guideline passage and cited spans cover most of it, so an uncited
 * claim can't ride along on one cited phrase. Patient-record spans count toward coverage (they are
 * grounded facts) but are not shown as citations.
 */
export function guidelineBacked(lines: CitedText[], minShare = 0.6): CitedText[] {
  return lines
    .filter((l) => l.citations.some((c) => c.sourceId !== PATIENT_DOC) && citedShare(l) >= minShare)
    .map((l) => ({ ...l, citations: l.citations.filter((c) => c.sourceId !== PATIENT_DOC) }));
}

const RULES = `Use only the patient record and the guideline documents. Write 3 to 5 points about this patient.
Do not assume any finding that is not in the patient record. Do not state any number that is not in the documents.
The MI model is diagnostic (is this an MI now), not prognostic.`;

/**
 * Builds whyMi, whyNotMi and actions: one guideline retrieval and one cited answer per section, in
 * parallel. The patient record goes in as a document, not in the prompt: with patient facts in the
 * prompt, Cohere's grounded chat mostly fails with 422 NO_VALID_RESPONSE_GENERATED.
 * nextTest is left for the counterfactual step.
 */
export async function analyze(p: Patient): Promise<Analysis> {
  const record = { id: PATIENT_DOC, source: "Patient record", url: "", audience: "clinician" as const, page: 0, section: "", text: patientFacts(p) };
  const findings = (p.model?.topDrivers ?? []).map(driverText).join("; ");
  const section = async (query: string, ask: string): Promise<CitedText[]> => {
    // Any failure (422, timeout, network) is retried once, then this section is empty and the others
    // still show. An answer with nothing guideline-backed is not retried: empty is the honest result
    // when the index doesn't cover the question, and resampling until something cites invites weak citations.
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return guidelineBacked(await generateCited(`${ask}\n${RULES}`, [record, ...(await retrieve(query))]));
      } catch (e) {
        console.error(`analyze ${p.id}: section failed (attempt ${attempt + 1}): ${e instanceof Error ? e.message.split("\n")[0] : e}`);
      }
    }
    return [];
  };
  const [whyMi, whyNotMi, actions] = await Promise.all([
    section(
      `Diagnostic criteria for acute myocardial infarction: troponin rise and fall, ischemic ECG changes, symptoms. ${findings}`,
      "Which of this patient's findings support an acute myocardial infarction, and which guideline criterion does each meet?",
    ),
    section(
      `Myocardial injury without infarction, non-ischemic and chronic causes of elevated troponin, type 2 MI. ${findings}. ${p.admissionReason}`,
      "Be the skeptic. What in this patient's record argues against an acute myocardial infarction, or points to another cause of these findings? Only raise alternatives that fit this patient's record.",
    ),
    section(
      `Initial management of suspected acute coronary syndrome or myocardial infarction: invasive strategy, antiplatelet therapy, monitoring. ${findings}`,
      "What are the recommended next actions for this patient now? STEMI-pathway treatments (primary PCI timelines, fibrinolysis) apply only if the record shows ST elevation or a STEMI equivalent such as new LBBB.",
    ),
  ]);
  return { whyMi, whyNotMi, nextTest: null, actions, generatedAt: new Date().toISOString() };
}
