import { z } from "zod";

/**
 * What the Stage 1 model reads: the patient's clinical record in the same shape as the training data
 * (GEMINI-Vital tables), not a list of engineered features. The model service turns this record into the
 * model's 128 features with the exact code used in training, so scoring in the app matches training.
 *
 * Extraction fills this from the admission note (and each update appended to it). Every repeated measurement
 * is kept with its time, because the model uses first, peak, last and the change between troponins (decision 7).
 * Times are hours since presentation; only data available at the current time is scored (window: 6 h).
 * Vocabulary below is the dataset's own; values outside it are dropped by validation.
 */

export const LAB_TESTS = ["troponin", "creatinine", "haemoglobin", "sodium", "potassium", "glucose", "urea", "wbc"] as const;
export const LAB_UNITS: Record<(typeof LAB_TESTS)[number], string> = {
  troponin: "ng/L (high-sensitivity troponin I)",
  creatinine: "µmol/L",
  haemoglobin: "g/L",
  sodium: "mmol/L",
  potassium: "mmol/L",
  glucose: "mmol/L",
  urea: "mmol/L",
  wbc: "10^9/L",
};
export const VITAL_TYPES = ["hr", "sbp", "dbp", "respiratory_rate", "temperature"] as const;
export const VITAL_UNITS: Record<(typeof VITAL_TYPES)[number], string> = {
  hr: "heart rate, beats/min",
  sbp: "systolic blood pressure, mmHg",
  dbp: "diastolic blood pressure, mmHg",
  respiratory_rate: "breaths/min",
  temperature: "°C",
};
export const RHYTHMS = ["Normal sinus", "Sinus tachycardia", "Sinus bradycardia", "Atrial fibrillation"] as const;
export const ST_SEGMENT = ["Normal", "Depression", "Elevation"] as const;
export const T_WAVE = ["Normal", "Inverted", "Nonspecific abnormality", "Peaked"] as const;
export const Q_WAVE = ["Normal", "Pathological"] as const;
export const ECG_REGIONS = ["Anterior", "Inferior", "Lateral", "Diffuse"] as const;
export const CONDUCTION = ["RBBB", "LBBB"] as const;
export const COMORBIDITIES = [
  "AIDS/HIV",
  "Cerebrovascular disease",
  "Chronic kidney disease",
  "Chronic pulmonary disease, including COPD",
  "Congestive heart failure",
  "Dementia",
  "Diabetes",
  "Hemiplegia or paraplegia",
  "Malignancy",
  "Mild liver disease",
  "Moderate or severe liver disease",
  "Peptic ulcer disease",
  "Peripheral vascular disease",
  "Rheumatic/connective-tissue disease",
] as const;
export const ADMISSION_REASONS = [
  "Abdominal pain",
  "Chest discomfort",
  "Chills",
  "Cough",
  "Diarrhea",
  "Fatigue or weakness",
  "Feeling feverish",
  "Heartburn",
  "Leg swelling",
  "Lightheadedness",
  "Nausea",
  "Palpitations",
  "Reduced exercise tolerance",
  "Reduced urine output",
  "Shortness of breath",
  "Sweating",
  "Vomiting",
] as const;
export const IMAGING = ["X-ray", "CT", "Ultrasound", "Echocardiography", "MRI"] as const;

const hours = z.number().min(0).nullable();

export const LabResult = z.object({
  test: z.enum(LAB_TESTS),
  value: z.number().min(0).describe("Result in the test's standard unit (see LAB_UNITS)"),
  collected_h: hours.describe("Hours after presentation the sample was collected; null if not stated"),
  available_h: hours.describe("Hours after presentation the result was available; null if not stated"),
});

export const Vital = z.object({
  type: z.enum(VITAL_TYPES),
  value: z.number().describe("Value in the vital's standard unit (see VITAL_UNITS)"),
  measured_h: hours.describe("Hours after presentation it was measured; null if not stated"),
});

export const Ecg = z.object({
  performed_h: hours.describe("Hours after presentation the ECG was done; null if not stated"),
  rhythm: z.enum(RHYTHMS).nullable(),
  st_segment: z.enum(ST_SEGMENT).nullable(),
  t_wave: z.enum(T_WAVE).nullable(),
  q_wave: z.enum(Q_WAVE).nullable(),
  affected_region: z.enum(ECG_REGIONS).nullable().describe("Leads/territory of the finding; null if none"),
  conduction_abnormality: z.enum(CONDUCTION).nullable().describe("Bundle branch block; null if none"),
});

export const ImagingOrder = z.object({
  modality: z.enum(IMAGING),
  ordered_h: hours.describe("Hours after presentation it was ordered; null if not stated"),
});

export const PatientFeatures = z.object({
  age: z.number().int().min(0).max(120).nullable().describe("Age in years"),
  sex: z.enum(["M", "F"]).nullable(),
  complaint_text: z
    .string()
    .describe("Symptoms the patient has and relevant history, in plain words from the note. Omit denied symptoms (the model does not read negation). No lab values"),
  admission_reasons: z.array(z.enum(ADMISSION_REASONS)).describe("Reasons for presentation, from the list"),
  comorbidities: z.array(z.enum(COMORBIDITIES)).describe("Pre-existing conditions, from the list"),
  labs: z.array(LabResult).describe("Every lab result, one entry per measurement, including every repeat troponin"),
  vitals: z.array(Vital).describe("Every vital sign measurement"),
  ecg: Ecg.nullable().describe("The first ECG; null if no ECG is documented"),
  imaging: z.array(ImagingOrder).describe("Imaging orders (orders, not results)"),
});
export type PatientFeatures = z.infer<typeof PatientFeatures>;
export type LabResult = z.infer<typeof LabResult>;

export const emptyFeatures = (): PatientFeatures => ({
  age: null,
  sex: null,
  complaint_text: "",
  admission_reasons: [],
  comorbidities: [],
  labs: [],
  vitals: [],
  ecg: null,
  imaging: [],
});
export type Vital = z.infer<typeof Vital>;
export type Ecg = z.infer<typeof Ecg>;
export type ImagingOrder = z.infer<typeof ImagingOrder>;
