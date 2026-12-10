import type { RoleId } from "../types/domain";

/** Role metadata drives navigation, workspace accents and demo descriptions. */
export interface RoleMeta {
  id: RoleId;
  label: string;
  personName: string;
  personTitle: string;
  tagline: string;
  /** Active nav pill + workspace accent. */
  activeChip: string;
  /** Soft tint used for the role's avatar tile. */
  avatar: string;
}

export const ROLE_ORDER: RoleId[] = [
  "nurse",
  "physician",
  "cardiologist",
  "pharmacist",
  "patient",
];

export const ROLE_META: Record<RoleId, RoleMeta> = {
  nurse: {
    id: "nurse",
    label: "Nurse",
    personName: "Priya Sharma, RN",
    personTitle: "Ward Nurse — Emergency Assessment Unit",
    tagline: "Intake, observations, outstanding investigations and result acknowledgement.",
    activeChip: "bg-teal-600 text-white",
    avatar: "bg-teal-50 text-teal-700 ring-teal-200",
  },
  physician: {
    id: "physician",
    label: "Physician",
    personName: "Dr. Elena Chen, MD",
    personTitle: "Emergency Physician",
    tagline: "Preserved admission prediction, explainability, missing information and pathway status.",
    activeChip: "bg-brand-600 text-white",
    avatar: "bg-brand-50 text-brand-700 ring-brand-200",
  },
  cardiologist: {
    id: "cardiologist",
    label: "Cardiologist",
    personName: "Dr. Adaeze Okafor, MD",
    personTitle: "Consultant Cardiologist",
    tagline: "Auto-generated structured referral with ECG findings and troponin progression.",
    activeChip: "bg-rose-600 text-white",
    avatar: "bg-rose-50 text-rose-700 ring-rose-200",
  },
  pharmacist: {
    id: "pharmacist",
    label: "Pharmacist",
    personName: "Sam Whitfield, PharmD",
    personTitle: "Clinical Pharmacist",
    tagline: "Medication reconciliation, kidney function and flagged discussion points.",
    activeChip: "bg-amber-600 text-white",
    avatar: "bg-amber-50 text-amber-700 ring-amber-200",
  },
  patient: {
    id: "patient",
    label: "Patient",
    personName: "Mr. Ashok Shah",
    personTitle: "Patient (synthetic demo record)",
    tagline: "Plain-language explanation of what is happening, in the preferred language.",
    activeChip: "bg-emerald-600 text-white",
    avatar: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  },
};
