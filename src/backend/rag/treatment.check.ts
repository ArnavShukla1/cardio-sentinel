// Run: npx tsx src/backend/rag/treatment.check.ts
import assert from "node:assert/strict";
import { verify } from "./treatment";
import type { GuidelineChunk } from "./retrieve";

const doc = (id: string, text: string) => ({ id, text, source: "G", page: 1 }) as GuidelineChunk;
const docs = [
  doc("a#1", "We recommend **ASA 81 mg** daily after MI.$^{12}$ In PLATO, ticagrelor reduced CV death (HR 0.80) compared with clopidogrel.\n\nWe recommend ticagrelor 90 mg twice daily in patients with NSTEMI. Clopidogrel 75 mg daily is suggested for patients who cannot take ticagrelor."),
  doc("b#2", "Moderate CKD (eGFR 30-59) is a minor bleeding risk criterion in patients on DAPT.34"), // bare reference number
  doc("c#3", "<tr><td><ul><li>If LDL-C &gt; 1.8 mmol/L despite a statin</li><li>consider adding ezetimibe</li></ul></td><td>Renal disease</td></tr>"),
];
const c = (summary: string, quote: string, source = "a#1") => ({ summary, source, quote });
const TICA_Q = "We recommend ticagrelor 90 mg twice daily in patients with NSTEMI.";
const TICA = c("Ticagrelor 90 mg twice daily in NSTEMI.", TICA_Q);
const PLATO = c("In PLATO, ticagrelor reduced CV death (HR 0.80) vs clopidogrel.", "In PLATO, ticagrelor reduced CV death (HR 0.80) compared with clopidogrel");
const CKD = c("Moderate CKD (eGFR 30-59) is a minor bleeding risk criterion.", "Moderate CKD (eGFR 30-59) is a minor bleeding risk criterion in patients on DAPT."); // cited a#1, really in b#2
const EZE_Q = "If LDL-C > 1.8 mmol/L despite a statin consider adding ezetimibe";
const EZE = c("Add ezetimibe if LDL-C > 1.8 mmol/L despite a statin.", EZE_Q, "c#3");
const item = (drug: string, treatment: object, benefit: object | null = null, caution: object | null = null) => ({ drug, treatment, benefit, caution });
const one = (raw: unknown) => verify([raw], docs)[0];

// Positive: the model's summary is shown, cited by the real passage span (formatting stripped), attributed where found.
const tica = one(item("ticagrelor", TICA, PLATO, CKD));
assert.deepEqual(
  [tica.treatment, tica.benefit!, tica.caution!].map((t) => [t.text, t.citations[0].text, t.citations[0].sourceId]),
  [
    [TICA.summary, TICA_Q, "a#1"],
    [PLATO.summary, PLATO.quote, "a#1"],
    [CKD.summary, CKD.quote, "b#2"],
  ],
);
assert.equal(one(item("ASA", c("ASA 81 mg daily after MI.", "We recommend ASA 81 mg daily after MI."))).treatment.citations[0].text, "We recommend ASA 81 mg daily after MI.");
assert.equal(one(item("ezetimibe", EZE)).treatment.citations[0].text, EZE_Q); // HTML table, &gt; decoded

// Negative: the whole option is dropped.
const dropped = (raw: unknown, why: string) => assert.deepEqual(verify([raw], docs), [], why);
dropped(item("ticagrelor", c("Ticagrelor 180 mg load then 90 mg twice daily.", TICA_Q)), "dose added to the summary");
dropped(item("ticagrelor", c("Ticagrelor gives a 20% relative risk reduction in death.", TICA_Q)), "derived figure");
dropped(item("ticagrelor", c("Ticagrelor 90 mg twice daily for at least 12 months.", TICA_Q)), "duration and comparison added");
dropped(item("ticagrelor", c("Ticagrelor 90 mg twice daily with ASA.", TICA_Q)), "drug added");
dropped(item("ticagrelor", c("Ticagrelor 90 mg twice daily.", "We recommend ticagrelor 180 mg load then 90 mg twice daily")), "quote not in the passage");
dropped(item("prasugrel", TICA), "drug not in the treatment claim");
dropped(item("ticagrelor", c("Ticagrelor.", "ticagrelor")), "one-word quote");
dropped(item("ticagrelor", TICA, null, c("Renal disease.", "Renal disease", "c#3")), "caution is a table cell: the option goes, not just the caution");
dropped(item("ticagrelor", TICA, null, c("eGFR < 30 is a minor bleeding risk criterion.", CKD.quote)), "caution summary flips the eGFR range");
dropped(item("ezetimibe", c(EZE.summary, EZE_Q.replace(">", "<"), "c#3")), "quote < vs passage &gt;");
dropped(item("ezetimibe", c(EZE.summary.replace(">", "<"), EZE_Q, "c#3")), "summary < vs quote >");
dropped(item("ezetimibe", c(EZE.summary.replace("1.8", "18"), EZE_Q.replace("1.8", "18"), "c#3")), "18 vs 1.8");
dropped(item("ezetimibe", c(EZE.summary.replace("1.8", "1"), EZE_Q.replace("1.8", "1"), "c#3")), "1 vs 1.8");
dropped({ drug: 5, treatment: TICA }, "malformed item");

// Negative: only the benefit is dropped.
const ASA = c("ASA 81 mg daily after MI.", "We recommend ASA 81 mg daily after MI.");
assert.equal(one(item("ASA", ASA, PLATO)).benefit, null, "benefit does not name ASA");
const CLOP = c("Clopidogrel 75 mg daily if ticagrelor cannot be taken.", "Clopidogrel 75 mg daily is suggested for patients who cannot take ticagrelor.");
assert.equal(one(item("clopidogrel", CLOP, PLATO)).benefit, null, "clopidogrel is only PLATO's comparator");
assert.equal(one(item("ticagrelor", TICA, c(PLATO.summary, "In PLATO, ticagrelor reduced CV death (HR 0.8"))).benefit, null, "truncated 0.80 in quote");
assert.equal(one(item("ticagrelor", TICA, c(PLATO.summary.replace("0.80", "0.8"), PLATO.quote))).benefit, null, "truncated 0.80 in summary");

// A drug named only as the comparator is not the option or the benefit (stemi-2019#50).
const BIV_Q = "We recommend the preferential use of bivalirudin over UFH or LMWH for procedural anticoagulation in patients with STEMI undergoing primary PCI who have a history of heparin-induced thrombocytopenia or a very high risk of bleeding (Strong Recommendation, Low-Quality Evidence).";
const bivDocs = [doc("s#50", BIV_Q), doc("t#1", "Ticagrelor reduced death compared with clopidogrel in addition to ASA and UFH.")];
const BIV = c("Prefer bivalirudin over UFH or LMWH in STEMI undergoing primary PCI with prior HIT or very high bleeding risk.", BIV_Q, "s#50");
assert.equal(verify([item("bivalirudin", BIV)], bivDocs).length, 1);
assert.deepEqual(verify([item("UFH", BIV)], bivDocs), [], "UFH is only the comparator");
assert.deepEqual(verify([item("LMWH", BIV)], bivDocs), [], "LMWH is only the comparator, two words past 'over'");
const ufh = c("UFH is the comparator here.", "Ticagrelor reduced death compared with clopidogrel in addition to ASA and UFH.", "t#1");
assert.equal(verify([item("bivalirudin", BIV, ufh)], bivDocs)[0].benefit, null, "benefit names bivalirudin nowhere");

// One bad item never loses the others.
assert.equal(verify([{ nonsense: true }, item("ticagrelor", TICA), item("x", c("x", "ticagrelor"))], docs).length, 1);
console.log("treatment.check ok");
