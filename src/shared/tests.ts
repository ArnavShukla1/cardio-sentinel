/**
 * Tests a clinician can order from the patient's page (MI work-up first). The nurse collects them.
 * `matches` links the model's "which test next" suggestion (analysis.nextTest.test) to an entry, so the
 * suggested test is preselected in the order dropdown.
 */
export const ORDERABLE_TESTS = [
  { name: "Repeat hs-troponin I", matches: /troponin/i },
  { name: "12-lead ECG", matches: /\becg\b|electrocardiogram/i },
  { name: "Complete blood count (CBC)", matches: /\bcbc\b|blood count|h(a)?emoglobin/i },
  { name: "Electrolytes and creatinine", matches: /electrolyte|creatinine|potassium|sodium|egfr|kidney/i },
  { name: "Blood glucose", matches: /glucose/i },
  { name: "Lipid panel", matches: /lipid|cholesterol/i },
  { name: "Chest X-ray", matches: /x-?ray|cxr/i },
  { name: "Echocardiogram", matches: /echo/i },
  { name: "Coronary CT angiogram", matches: /\bct\b|angio/i },
] as const;

export type OrderableTest = (typeof ORDERABLE_TESTS)[number]["name"];

export const isOrderableTest = (name: string): name is OrderableTest => ORDERABLE_TESTS.some((t) => t.name === name);

/** The orderable test that matches the model's suggestion, if any. */
export const suggestedOrder = (suggestion: string | null | undefined): OrderableTest | null =>
  (suggestion && ORDERABLE_TESTS.find((t) => t.matches.test(suggestion))?.name) || null;
