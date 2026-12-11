// Body-map regions the bedside tablet sends in PatientReport.bodyMap, and how the clinician view and the
// note describe them. Left and right are the patient's own sides.

export const BODY_REGIONS = [
  { id: "head", label: "Head", note: "headache" },
  { id: "jaw_neck", label: "Jaw and neck", note: "jaw and neck pain" },
  { id: "chest_center", label: "Centre of chest", note: "central chest pain or pressure" },
  { id: "chest_left", label: "Left chest", note: "left-sided chest pain" },
  { id: "chest_right", label: "Right chest", note: "right-sided chest pain" },
  { id: "shoulder_left", label: "Left shoulder", note: "left shoulder pain" },
  { id: "shoulder_right", label: "Right shoulder", note: "right shoulder pain" },
  { id: "arm_left", label: "Left arm", note: "left arm pain" },
  { id: "arm_right", label: "Right arm", note: "right arm pain" },
  { id: "upper_abdomen", label: "Upper belly", note: "upper abdominal (epigastric) pain" },
  { id: "lower_abdomen", label: "Lower belly", note: "lower abdominal pain" },
  { id: "neck_back", label: "Back of neck", note: "pain at the back of the neck" },
  { id: "back_upper_left", label: "Upper back, left", note: "left upper back pain" },
  { id: "back_upper_right", label: "Upper back, right", note: "right upper back pain" },
  { id: "back_lower", label: "Lower back", note: "lower back pain" },
] as const;

export type BodyRegionId = (typeof BODY_REGIONS)[number]["id"];

const BY_ID = new Map<string, (typeof BODY_REGIONS)[number]>(BODY_REGIONS.map((r) => [r.id, r]));

export const isBodyRegion = (id: string): id is BodyRegionId => BY_ID.has(id);
export const bodyRegionLabel = (id: string) => BY_ID.get(id)?.label ?? id;

/**
 * One English sentence for the note, e.g. "Patient marked on the body map: central chest pain or pressure, left arm pain."
 * Appended to the complaint note like any other update, so it reaches the model only through the symptom words
 * the model already reads (chest pain, arm, jaw). Empty string when nothing was marked.
 */
export function bodyMapToNote(ids: string[]): string {
  const notes = ids.filter(isBodyRegion).map((id) => BY_ID.get(id)!.note);
  return notes.length ? `Patient marked on the body map: ${notes.join(", ")}.` : "";
}
