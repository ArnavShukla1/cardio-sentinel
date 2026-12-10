/**
 * SEED DATA — SYNTHETIC DEMONSTRATION PATIENT.
 *
 * Mr. Ashok Shah is the official synthetic demo patient. Every value below
 * (vital signs, laboratory results, reference ranges, model output) is
 * fabricated for product demonstration and clearly labeled as simulated in
 * the UI. No real patient data is used anywhere in this project.
 */
import type {
  ClinicalUser,
  InvestigationOrder,
  InformationGap,
  Patient,
  LabResult,
  VitalSigns,
} from "../types/domain";
import type { TimelineEvent } from "../types/timeline";
import type { AdmissionPrediction } from "../types/prediction";

/** The simulated clinical day: Wednesday 10 December 2026. */
const DEMO_DAY = Date.UTC(2026, 11, 10, 0, 0, 0);

/** Construct a simulated epoch time on the demo day. */
export const at = (hour: number, minute = 0): number =>
  DEMO_DAY + hour * 3_600_000 + minute * 60_000;

/** Simulation starts at 11:30 — the repeat troponin (12:00) is still pending. */
export const SIM_START = at(11, 30);

/** The moment the repeat troponin result becomes available: 12:00. */
export const REPEAT_TROPONIN_RESULTED_AT = at(12, 0);

export const USERS: Record<ClinicalUser["role"], ClinicalUser> = {
  nurse: {
    id: "u-nurse",
    role: "nurse",
    name: "Priya Sharma",
    credentials: "RN",
    title: "Ward Nurse — Emergency Assessment Unit",
  },
  physician: {
    id: "u-physician",
    role: "physician",
    name: "Dr. Elena Chen",
    credentials: "MD",
    title: "Emergency Physician",
  },
  cardiologist: {
    id: "u-cardiologist",
    role: "cardiologist",
    name: "Dr. Adaeze Okafor",
    credentials: "MD",
    title: "Consultant Cardiologist",
  },
  pharmacist: {
    id: "u-pharmacist",
    role: "pharmacist",
    name: "Sam Whitfield",
    credentials: "PharmD",
    title: "Clinical Pharmacist",
  },
  patient: {
    id: "u-patient",
    role: "patient",
    name: "Mr. Ashok Shah",
    credentials: "",
    title: "Patient (synthetic demo record)",
  },
};

export const PATIENT: Patient = {
  id: "p-ashok-shah",
  name: "Mr. Ashok Shah",
  age: 58,
  sex: "male",
  mrn: "CS-SYN-001",
  ward: "Emergency Assessment Unit",
  bed: "Bed 4",
  admittedAt: at(8, 0),
  presentingComplaint: "Central chest pain for 90 minutes, radiating to left arm, with sweating",
  allergies: ["Penicillin (rash)"],
  comorbidities: [
    { id: "cm-1", label: "Type 2 diabetes", detail: "Diagnosed 10 years ago; on metformin" },
    { id: "cm-2", label: "Hypertension", detail: "On ramipril; BP often 150s at home" },
  ],
  medications: [
    {
      id: "m-1",
      name: "Metformin",
      dose: "500 mg",
      route: "oral",
      schedule: "twice daily",
      origin: "home",
      status: "pending-review",
      note: "Home medication — reconciliation in progress",
    },
    {
      id: "m-2",
      name: "Ramipril",
      dose: "5 mg",
      route: "oral",
      schedule: "once daily",
      origin: "home",
      status: "pending-review",
      note: "Home medication — reconciliation in progress",
    },
    {
      id: "m-3",
      name: "Atorvastatin",
      dose: "20 mg",
      route: "oral",
      schedule: "at night",
      origin: "home",
      status: "pending-review",
      note: "Home medication — reconciliation in progress",
    },
    {
      id: "m-4",
      name: "Aspirin",
      dose: "300 mg",
      route: "oral",
      schedule: "single dose (pathway order)",
      origin: "inpatient",
      status: "active",
      note: "Administered 08:20 per simulated ED chest-pain pathway order",
    },
  ],
  socialNotes: [
    "Ex-smoker — approximately 20 pack-years, stopped 5 years ago",
    "Retired teacher, lives with spouse, independent daily activities",
  ],
  preferredLanguage: "en",
  interpreterRequired: false,
};

export const VITALS: VitalSigns[] = [
  {
    id: "v-1",
    recordedAt: at(8, 2),
    recordedBy: "triage",
    systolic: 158,
    diastolic: 94,
    heartRate: 88,
    respiratoryRate: 18,
    oxygenSaturation: 96,
    temperature: 36.7,
    painScore: 6,
  },
  {
    id: "v-2",
    recordedAt: at(10, 0),
    recordedBy: "u-nurse",
    systolic: 146,
    diastolic: 90,
    heartRate: 84,
    respiratoryRate: 16,
    oxygenSaturation: 97,
    temperature: 36.8,
    painScore: 4,
  },
];

export const LABS: LabResult[] = [
  {
    id: "lab-trop-1",
    panel: "Cardiac markers",
    name: "hs-Troponin T",
    value: 185,
    unit: "ng/L",
    referenceRange: "< 14 ng/L (lab-configured, synthetic)",
    flagged: "raised",
    collectedAt: at(8, 10),
    resultedAt: at(9, 5),
    status: "acknowledged",
    acknowledgedBy: "Priya Sharma, RN",
    acknowledgedAt: at(9, 12),
    broadcast: true,
  },
  {
    id: "lab-trop-2",
    panel: "Cardiac markers",
    name: "hs-Troponin T (3-hour repeat)",
    value: 342,
    unit: "ng/L",
    referenceRange: "< 14 ng/L (lab-configured, synthetic)",
    flagged: "critical",
    collectedAt: at(11, 10),
    resultedAt: REPEAT_TROPONIN_RESULTED_AT,
    priorValue: 185,
    priorCollectedAt: at(8, 10),
    status: "resulted",
    broadcast: false, // becomes visible & broadcast when the clock reaches 12:00
  },
  {
    id: "lab-creat-1",
    panel: "Renal function",
    name: "Creatinine",
    value: 98,
    unit: "µmol/L",
    referenceRange: "60–110 µmol/L (lab-configured, synthetic)",
    flagged: "normal",
    collectedAt: at(8, 10),
    resultedAt: at(9, 20),
    status: "acknowledged",
    acknowledgedBy: "Priya Sharma, RN",
    acknowledgedAt: at(9, 24),
    broadcast: true,
  },
  {
    id: "lab-hba1c-1",
    panel: "Diabetes monitoring",
    name: "HbA1c",
    value: 62,
    unit: "mmol/mol",
    referenceRange: "Synthetic demo value; above target range for this record",
    flagged: "raised",
    collectedAt: at(8, 10),
    resultedAt: at(9, 25),
    status: "acknowledged",
    acknowledgedBy: "Priya Sharma, RN",
    acknowledgedAt: at(9, 30),
    broadcast: true,
  },
];

export const INVESTIGATIONS: InvestigationOrder[] = [
  {
    id: "inv-1",
    name: "Serial troponin (3-hour repeat)",
    detail: "Drawn 11:10 by Nurse Sharma — result expected from laboratory around 12:00",
    orderedAt: at(8, 25),
    dueAt: at(12, 0),
    status: "in-progress",
  },
  {
    id: "inv-2",
    name: "Repeat 12-lead ECG",
    detail: "Per serial ECG protocol (simulated pathway)",
    orderedAt: at(10, 35),
    dueAt: at(12, 30),
    status: "in-progress",
  },
  {
    id: "inv-3",
    name: "Lipid profile",
    detail: "Drawn 08:10 — awaiting laboratory analysis",
    orderedAt: at(8, 10),
    status: "awaiting-sample",
  },
  {
    id: "inv-4",
    name: "Chest X-ray",
    detail: "Reported 09:40 — no acute changes (synthetic report)",
    orderedAt: at(8, 15),
    status: "completed",
    completedAt: at(9, 40),
    completedBy: "Radiology (simulated)",
  },
  {
    id: "inv-5",
    name: "Cardiology consult",
    detail: "Referral accepted — review scheduled 13:00",
    orderedAt: at(9, 35),
    dueAt: at(13, 0),
    status: "in-progress",
  },
];

export const INFORMATION_GAPS: InformationGap[] = [
  {
    id: "gap-1",
    label: "Family history of cardiac disease",
    detail: "Not yet documented on admission clerking",
    requested: false,
    source: "history",
  },
  {
    id: "gap-2",
    label: "Prior ECG for comparison",
    detail: "No previous ECG available in shared records",
    requested: false,
    source: "records",
  },
  {
    id: "gap-3",
    label: "Medication adherence history",
    detail: "Pharmacist reconciliation in progress — adherence interview outstanding",
    requested: false,
    source: "history",
  },
  {
    id: "gap-4",
    label: "GP summary from primary care",
    detail: "Record requested from family doctor (simulated interface)",
    requested: false,
    source: "records",
  },
];

/**
 * ADMISSION-TIME PREDICTION — preserved by design.
 * Generated at 08:00 from admission-time features ONLY.
 * Note that the 09:05 troponin is NOT among them: it is a post-admission
 * observation and is deliberately excluded from this immutable output.
 */
export const PREDICTION: AdmissionPrediction = {
  modelId: "CardioSentinel-Index v0.9-demo",
  generatedAt: at(8, 0),
  horizonHours: 6,
  probability: 0.32,
  riskBand: "enhanced",
  bandLabel: "Enhanced-risk band (simulated demo output)",
  features: [
    {
      id: "f-1",
      label: "ECG at triage — ST depression V4–V6",
      contribution: 0.32,
      direction: "raises",
      detail: "Simulated attribution: the strongest admission-time contributor",
    },
    {
      id: "f-2",
      label: "Chest pain character — central, radiating, diaphoresis",
      contribution: 0.26,
      direction: "raises",
      detail: "Documented by triage at 08:02",
    },
    {
      id: "f-3",
      label: "Type 2 diabetes",
      contribution: 0.18,
      direction: "raises",
      detail: "From past medical history",
    },
    {
      id: "f-4",
      label: "Hypertension",
      contribution: 0.14,
      direction: "raises",
      detail: "From past medical history",
    },
    {
      id: "f-5",
      label: "Age 58, male",
      contribution: 0.12,
      direction: "raises",
      detail: "Demographic inputs",
    },
    {
      id: "f-6",
      label: "Ex-smoker (stopped 5 years ago)",
      contribution: 0.06,
      direction: "raises",
      detail: "From social history",
    },
    {
      id: "f-7",
      label: "Family history of cardiac disease",
      contribution: 0,
      direction: "raises",
      detail: "Not documented at admission — model could not use this input",
      isDataGap: true,
    },
  ],
  immutableNote:
    "Generated at admission from admission-time features only. This output is preserved unchanged; post-admission observations are displayed separately and never alter it.",
};

/** Seed timeline — events up to simulation start (11:30). */
export const TIMELINE: TimelineEvent[] = [
  {
    id: "t-1",
    at: at(8, 0),
    category: "presentation",
    title: "Admitted with central chest pain",
    detail: "90 minutes of central chest pain radiating to the left arm, with sweating. Triage category 2 (simulated).",
    sourceLabel: "ED Triage",
    sourceRole: "triage",
  },
  {
    id: "t-2",
    at: at(8, 0),
    category: "prediction",
    title: "Admission-time MI prediction generated",
    detail: "CardioSentinel-Index v0.9-demo — 6-hour horizon. Output preserved at admission.",
    sourceLabel: "CardioSentinel (system)",
    sourceRole: "system",
  },
  {
    id: "t-3",
    at: at(8, 5),
    category: "ecg",
    title: "12-lead ECG: sinus rhythm 88 bpm, ST depression V4–V6",
    detail: "Lateral ST-segment depression recorded at triage (synthetic demo finding).",
    sourceLabel: "ED Triage",
    sourceRole: "triage",
  },
  {
    id: "t-4",
    at: at(8, 10),
    category: "lab",
    title: "Admission bloods drawn",
    detail: "hs-troponin T, renal panel, HbA1c, lipid profile collected.",
    sourceLabel: "Phlebotomy",
    sourceRole: "triage",
  },
  {
    id: "t-5",
    at: at(8, 20),
    category: "medication",
    title: "Aspirin 300 mg administered",
    detail: "Simulated ED chest-pain pathway order — administered by nursing team.",
    sourceLabel: "Priya Sharma, RN",
    sourceRole: "nurse",
  },
  {
    id: "t-6",
    at: at(9, 5),
    category: "lab",
    title: "hs-Troponin T resulted: 185 ng/L",
    detail: "Above lab-configured reference range. Broadcast to care team.",
    sourceLabel: "CardioSentinel (system)",
    sourceRole: "system",
    linkedId: "lab-trop-1",
  },
  {
    id: "t-7",
    at: at(9, 12),
    category: "communication",
    title: "Result acknowledgement recorded",
    detail: "Nurse Priya Sharma acknowledged the 185 ng/L troponin result.",
    sourceLabel: "Priya Sharma, RN",
    sourceRole: "nurse",
    linkedId: "lab-trop-1",
  },
  {
    id: "t-8",
    at: at(9, 35),
    category: "referral",
    title: "Cardiology referral initiated",
    detail: "Referral generated from shared patient record and sent to cardiology (pathway-triggered).",
    sourceLabel: "Dr. Elena Chen, MD",
    sourceRole: "physician",
  },
  {
    id: "t-9",
    at: at(10, 0),
    category: "observation",
    title: "Nursing round completed",
    detail: "BP 146/90, HR 84, SpO₂ 97%, pain 4/10. Patient comfortable in bed.",
    sourceLabel: "Priya Sharma, RN",
    sourceRole: "nurse",
  },
  {
    id: "t-10",
    at: at(10, 30),
    category: "review",
    title: "ED physician review",
    detail: "Symptoms stable; serial troponin and serial ECG plan confirmed. Cardiology review scheduled 13:00.",
    sourceLabel: "Dr. Elena Chen, MD",
    sourceRole: "physician",
  },
  {
    id: "t-11",
    at: at(11, 10),
    category: "lab",
    title: "Serial troponin drawn (3-hour repeat)",
    detail: "Sample collected and sent to laboratory.",
    sourceLabel: "Priya Sharma, RN",
    sourceRole: "nurse",
    linkedId: "lab-trop-2",
  },
];
