import { CohereError } from "cohere-ai";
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
    `Findings pushing it down:\n${list(drivers.filter((d) => d.shap <= 0))}`,
    `Extracted data: ${JSON.stringify(p.features)}`,
  ].join("\n\n");
}

const PATIENT_DOC = "patient";

/**
 * Keeps lines that cite at least one guideline passage, without their patient-record citations.
 * A line citing only the patient record, or nothing, is not guideline-backed: dropped.
 */
export function guidelineBacked(lines: CitedText[]): CitedText[] {
  return lines
    .map((l) => ({ ...l, citations: l.citations.filter((c) => c.sourceId !== PATIENT_DOC) }))
    .filter((l) => l.citations.length > 0);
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
    const docs = await retrieve(query);
    // command-a-plus is flaky here: some answers fail with 422 or time out, about half come back with no
    // citations at all. Retry any of these, up to 3 tries; then the section is empty rather than failing the others.
    // ponytail: ~12% of sections still come back empty at 3 tries; another chat model is the real fix.
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const lines = guidelineBacked(await generateCited(`${ask}\n${RULES}`, [record, ...docs]));
        if (lines.length) return lines;
      } catch (e) {
        // statusCode is undefined on a timeout
        if (!(e instanceof CohereError && (e.statusCode === 422 || e.statusCode === undefined))) throw e;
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
      "What are the recommended next actions for this patient now? STEMI-only treatments (primary PCI timelines, fibrinolysis) apply only if the record shows ST elevation.",
    ),
  ]);
  return { whyMi, whyNotMi, nextTest: null, actions, generatedAt: new Date().toISOString() };
}
