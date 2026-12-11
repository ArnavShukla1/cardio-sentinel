import { z } from "zod";
import { categories } from "./model-columns";

// One patient shaped like the training dataset's tables, as extracted from a note.
// Times are hours after hospital presentation, like the notebook's coll_h / meas_h / order_h / ecg_h.
// Units: ponytail: assumed to match the dataset (Canadian SI). Creatinine µmol/L and troponin ng/L are
// confirmed by the notebook (eGFR divides by 88.4; troponin limits 16/34 ng/L); confirm the rest.
const hours = z.number().min(0).max(72).describe("Hours after hospital presentation. 0 for initial or admission values; 3 for a repeat at 3 hours");

export const LAB_UNITS = {
  troponin: "ng/L, high-sensitivity troponin (I or T)",
  creatinine: "µmol/L",
  glucose: "mmol/L",
  haemoglobin: "g/L",
  potassium: "mmol/L",
  sodium: "mmol/L",
  urea: "mmol/L",
  wbc: "×10⁹/L",
} as const;
export const VITAL_UNITS = {
  hr: "beats/min",
  sbp: "mmHg, systolic",
  dbp: "mmHg, diastolic",
  respiratory_rate: "breaths/min",
  temperature: "°C",
} as const;
const unitList = (u: Record<string, string>) => Object.entries(u).map(([k, v]) => `${k}: ${v}`).join("; ");

export const LabRow = z.object({
  test: z.enum(Object.keys(LAB_UNITS) as [keyof typeof LAB_UNITS]).describe("Only these tests; skip any other lab"),
  value: z.number().min(0).describe(`Value converted to these units. ${unitList(LAB_UNITS)}`),
  hours,
});
export const VitalRow = z.object({
  type: z.enum(Object.keys(VITAL_UNITS) as [keyof typeof VITAL_UNITS]).describe("Only these vitals; skip any other"),
  value: z.number().describe(`Value in these units. ${unitList(VITAL_UNITS)}. Blood pressure 148/92 is sbp 148 and dbp 92`),
  hours,
});
export const ImagingRow = z.object({ modality: z.enum(categories("img_")).describe("An imaging study ordered or done"), hours });
const ecgField = (prefix: string, what: string) => z.enum(categories(prefix)).nullable().describe(`${what}; null if not stated`);
export const Ecg = z.object({
  hours,
  rhythm: ecgField("rhythm_", "Rhythm"),
  st_segment: ecgField("st_segment_", "ST segment"),
  t_wave: ecgField("t_wave_", "T wave"),
  q_wave: ecgField("q_wave_", "Q wave"),
  affected_region: ecgField("affected_region_", "Region of the ECG finding"),
  conduction_abnormality: ecgField("conduction_abnormality_", "Bundle branch block"),
});

export const PatientRecord = z.object({
  age: z.number().int().min(0).max(120).nullable().describe("Age in years"),
  sex: z.enum(["M", "F"]).nullable(),
  admission_reason_text: z.string().nullable().describe("Reason for admission as written in the note, a few words"),
  admission_reasons: z
    .array(z.enum(categories("adm_")))
    .describe("Only the reasons the note gives for admission or presentation (e.g. its 'Reason for admission' line), mapped to these categories. Not every symptom mentioned"),
  comorbidities: z.array(z.enum(categories("cm_"))).describe("Every pre-existing condition in the past medical history that matches one of these categories. Diabetes of any type is Diabetes; peripheral arterial disease is Peripheral vascular disease"),
  complaint_text: z
    .string()
    .describe(
      "A short admission summary in plain clinical words: the symptoms the patient HAS, every item of the past medical history, smoking, and family history. " +
        "Never mention a symptom or condition the note says is absent, denied or not known. Write family history as 'family history of <condition>'",
    ),
  labs: z.array(LabRow),
  vitals: z.array(VitalRow),
  imaging: z.array(ImagingRow),
  ecg: Ecg.nullable().describe("The first ECG; null if none"),
});
export type PatientRecord = z.infer<typeof PatientRecord>;
