import type { Patient } from "@/shared/types";
import type { PatientFeatures } from "@/shared/features";

// Synthetic patients for the prepopulated board. Never real patient data.
// Records are written by hand (no extraction), so a restart costs no Cohere calls; they are scored lazily
// by the local model service the first time the board is listed (scoreUnscored in pipeline/run.ts).

// Invented names so the board reads like a ward; any resemblance to a real person is coincidental
const NAMES: Record<string, string> = {
  p1: "Margaret Chen", p2: "Rajesh Patel", p3: "David Okafor", p4: "Eleanor Roy",
  p5: "Harjit Gill", p6: "Sunita Sharma", p7: "Michel Tremblay",
};

const seed = (id: string, bed: string, admissionReason: string, note: string, features: PatientFeatures): Patient => ({
  id, bed, name: NAMES[id], admissionReason, note, features,
  age: features.age, sex: features.sex,
  events: [], reports: [], riskHistory: [], model: null, analysis: null, alerts: [],
});

const lab = (test: PatientFeatures["labs"][number]["test"], value: number, collected_h = 0, available_h = 1) => ({ test, value, collected_h, available_h });
const vitals = (hr: number, sbp: number, dbp: number, rr: number, temp: number, h = 0): PatientFeatures["vitals"] => [
  { type: "hr", value: hr, measured_h: h },
  { type: "sbp", value: sbp, measured_h: h },
  { type: "dbp", value: dbp, measured_h: h },
  { type: "respiratory_rate", value: rr, measured_h: h },
  { type: "temperature", value: temp, measured_h: h },
];
const ecg = (rhythm: NonNullable<PatientFeatures["ecg"]>["rhythm"], over: Partial<NonNullable<PatientFeatures["ecg"]>> = {}): PatientFeatures["ecg"] => ({
  performed_h: 0.3, rhythm, st_segment: "Normal", t_wave: "Normal", q_wave: "Normal", affected_region: null, conduction_abnormality: null, ...over,
});

export const seedPatients: Patient[] = [
  seed("p1", "4A", "Community-acquired pneumonia",
    `71F with 3 days of productive cough, fever and rigors. Background COPD.
Febrile 38.6, HR 92, RR 22, BP 128/74, SpO2 91% on air. Crackles right base.
CXR: right lower lobe consolidation. WCC 15.8.
Plan: IV antibiotics, oxygen to target 88-92%.`,
    {
      age: 71, sex: "F",
      complaint_text: "productive cough, fever and rigors for 3 days. history of COPD.",
      admission_reasons: ["Cough", "Feeling feverish", "Chills"],
      comorbidities: ["Chronic pulmonary disease, including COPD"],
      labs: [lab("wbc", 15.8), lab("creatinine", 82), lab("sodium", 134)],
      vitals: vitals(92, 128, 74, 22, 38.6),
      ecg: ecg("Normal sinus"),
      imaging: [{ modality: "X-ray", ordered_h: 0.5 }],
    }),

  seed("p2", "4B", "Cellulitis, left leg",
    `58M with 4 days of spreading redness and swelling of the left shin after a garden scratch.
Afebrile, HR 82, BP 134/80. Warm, tender erythema to mid-calf, marked.
WCC 12.1, CRP 64. No ECG changes. Plan: IV cefazolin, elevate.`,
    {
      age: 58, sex: "M",
      complaint_text: "spreading redness, warmth and swelling of the left lower leg after a scratch.",
      admission_reasons: ["Leg swelling"],
      comorbidities: [],
      labs: [lab("wbc", 12.1), lab("creatinine", 76), lab("glucose", 6.1)],
      vitals: vitals(82, 134, 80, 16, 37.4),
      ecg: null,
      imaging: [{ modality: "Ultrasound", ordered_h: 2 }],
    }),

  seed("p3", "4C", "Shortness of breath",
    `64M, type 2 diabetes, CKD stage 3, hypertension, ex-smoker. Father died of MI.
Acute shortness of breath and profuse sweating while walking, with nausea and lightheadedness. No chest pain.
HR 98, BP 148/92, RR 24. ECG: sinus tachycardia, T-wave inversion laterally.
Troponin 185 ng/L at presentation, creatinine 172. Repeat troponin pending.`,
    {
      age: 64, sex: "M",
      complaint_text: "acute shortness of breath and profuse sweating while walking, with nausea and lightheadedness. history of type 2 diabetes, chronic kidney disease, hypertension, dyslipidemia. former smoker. family history: father died of myocardial infarction.",
      admission_reasons: ["Shortness of breath", "Sweating"],
      comorbidities: ["Diabetes", "Chronic kidney disease"],
      labs: [lab("troponin", 185, 0, 1), lab("creatinine", 172, 0, 1), lab("glucose", 11.2, 0, 1)],
      vitals: vitals(98, 148, 92, 24, 36.9),
      ecg: ecg("Sinus tachycardia", { t_wave: "Inverted", affected_region: "Lateral" }),
      imaging: [{ modality: "X-ray", ordered_h: 1 }],
    }),

  seed("p4", "4D", "Fractured neck of femur",
    `84F, mechanical fall at home onto right hip, no loss of consciousness.
Shortened, externally rotated right leg. X-ray: displaced intracapsular fracture.
HR 88, BP 142/78. Hb 118. Background mild dementia. For hemiarthroplasty tomorrow.`,
    {
      age: 84, sex: "F",
      complaint_text: "fall at home with right hip pain, unable to weight bear. history of mild dementia.",
      admission_reasons: [],
      comorbidities: ["Dementia"],
      labs: [lab("haemoglobin", 118), lab("creatinine", 88), lab("sodium", 138)],
      vitals: vitals(88, 142, 78, 16, 36.7),
      ecg: ecg("Normal sinus"),
      imaging: [{ modality: "X-ray", ordered_h: 0.5 }],
    }),

  seed("p5", "5A", "COPD exacerbation",
    `76M, severe COPD and heart failure, 2 days of worsening breathlessness and wheeze, more sputum.
HR 108, BP 136/84, RR 26, SpO2 86% on air. Bilateral ankle oedema.
ECG: atrial fibrillation, rate 108. Troponin 38 ng/L. CXR: hyperinflation, no consolidation.`,
    {
      age: 76, sex: "M",
      complaint_text: "worsening shortness of breath, wheeze and increased sputum for 2 days, ankle swelling. history of COPD and heart failure.",
      admission_reasons: ["Shortness of breath", "Cough", "Leg swelling"],
      comorbidities: ["Chronic pulmonary disease, including COPD", "Congestive heart failure"],
      labs: [lab("troponin", 38), lab("wbc", 11.4), lab("creatinine", 118), lab("potassium", 4.6)],
      vitals: vitals(108, 136, 84, 26, 37.2),
      ecg: ecg("Atrial fibrillation"),
      imaging: [{ modality: "X-ray", ordered_h: 0.5 }],
    }),

  seed("p6", "5B", "Urinary tract infection",
    `69F, 3 days of dysuria and frequency, now vomiting and weak. Diabetic.
Temp 38.2, HR 96, BP 118/70. Suprapubic tenderness. Urine dip: nitrites and leukocytes.
WCC 13.5, creatinine 104, glucose 14.0. Troponin 14 ng/L. Some epigastric discomfort, put down to vomiting.`,
    {
      age: 69, sex: "F",
      complaint_text: "painful urination and frequency for 3 days, vomiting, fatigue and weakness, some epigastric discomfort. history of type 2 diabetes.",
      admission_reasons: ["Vomiting", "Fatigue or weakness", "Feeling feverish"],
      comorbidities: ["Diabetes"],
      labs: [lab("wbc", 13.5), lab("creatinine", 104), lab("glucose", 14.0), lab("troponin", 14)],
      vitals: vitals(96, 118, 70, 18, 38.2),
      ecg: ecg("Normal sinus"),
      imaging: [],
    }),

  seed("p7", "5C", "Chest discomfort, query ACS",
    `59M, smoker, hypertensive, 2 hours of central chest tightness at rest with sweating, now easing.
HR 92, BP 162/96. ECG: ST depression and T-wave inversion in V4-V6.
Troponin 410 ng/L. Aspirin given, cardiology review requested.`,
    {
      age: 59, sex: "M",
      complaint_text: "central chest tightness at rest for 2 hours with sweating. current smoker, hypertension.",
      admission_reasons: ["Chest discomfort", "Sweating"],
      comorbidities: ["Peripheral vascular disease"],
      labs: [lab("troponin", 410), lab("creatinine", 94), lab("haemoglobin", 148)],
      vitals: vitals(92, 162, 96, 18, 36.8),
      ecg: ecg("Normal sinus", { st_segment: "Depression", t_wave: "Inverted", affected_region: "Lateral" }),
      imaging: [{ modality: "X-ray", ordered_h: 1 }, { modality: "Echocardiography", ordered_h: 2 }],
    }),
];

/** Demo patients whose analysis and treatment plan are hand-checked below: live runs never overwrite them. */
export const FIXED_ANALYSIS = new Set<string>([]);

export const beds = ["4A", "4B", "4C", "4D", "5A", "5B", "5C", "5D"];
