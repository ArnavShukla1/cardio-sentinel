import type { PageChunk } from "./chunk";

/** The guideline sources. Files go in data/guidelines/raw/; scripts/index-guidelines.ts builds the index. */
export const GUIDELINES: { id: string; file: string; title: string; url: string}[] = [
  { id: "udmi-2018", file: "thygesen-et-al-2018-fourth-universal-definition-of-myocardial-infarction-(2018).pdf", title: "Fourth Universal Definition of Myocardial Infarction (2018)", url: "https://www.ahajournals.org/doi/10.1161/CIR.0000000000000617" },
  { id: "stemi-2019", file: "stemi-2019.pdf", title: "2019 CCS/CAIC Guidelines for the Acute Management of STEMI", url: "https://caic-acci.org/wp-content/uploads/2020/03/2019-STEMI-Guidelines.pdf" },
  { id: "antiplatelet-2023", file: "PIIS0828282X2301841X.pdf", title: "2023 CCS/CAIC Focused Update: Antiplatelet Therapy", url: "https://onlinecjc.ca/article/S0828-282X(23)01841-X/fulltext" },
  { id: "prevention-gap-2025", file: "PIIS0828282X25012735.pdf", title: "Closing the Practice Gap in Secondary Prevention After ACS: a Provincial Implementation Pathway (CJC)", url: "https://onlinecjc.ca/article/S0828-282X(25)01273-5/fulltext" },
  { id: "acs-prevention-2026", file: "acs-prevention-pathway-2026.pdf", title: "CCS ACS Secondary Prevention Pathway (2026)", url: "https://ccs.ca/wp-content/uploads/2026/03/CCS-ACS_Prevention_Pathway_ENG-2026_v2.pdf" },
  { id: "spp-family-2026", file: "spp-family-physicians.pdf", title: "CCS Secondary Prevention Pathway for Family Physicians", url: "https://ccs.ca/wp-content/uploads/2026/01/CCS-SPP-for-Family-Physicians_FINAL.pdf" },
];

export const INDEX_PATH = "data/guidelines/index.json";

export interface GuidelineChunk extends PageChunk {
  id: string; // "<guideline id>#<n>"
  source: string; // guideline title
  url: string;
}
export interface IndexedChunk extends GuidelineChunk {
  embedding: number[];
}
