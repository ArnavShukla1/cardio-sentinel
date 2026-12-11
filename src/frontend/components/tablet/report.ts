import type { UpdateRequest } from "@/shared/types";
import { isBodyRegion } from "@/shared/bodyMap";
import { canSpeak } from "@/shared/voice";

export type PatientReportRequest = Extract<UpdateRequest, { type: "patient_report" }>;

/** The patient_report body for POST /api/patients/[id]/updates. Returns null when there is nothing to send. */
export function buildReport(input: {
  language: string;
  text?: string;
  audio?: { base64: string; mimeType: string } | null;
  bodyMap: string[];
}): PatientReportRequest | null {
  const text = input.text?.trim() || undefined;
  const audio = input.audio && canSpeak(input.language) ? input.audio : null; // never send voice the transcriber can't read
  const bodyMap = [...new Set(input.bodyMap.filter(isBodyRegion))];
  if (!text && !audio && bodyMap.length === 0) return null;
  return {
    type: "patient_report",
    language: input.language,
    ...(text ? { text } : {}),
    ...(audio ? { audioBase64: audio.base64, audioMimeType: audio.mimeType } : {}),
    bodyMap,
  };
}

/** Blob -> base64 without the "data:...;base64," prefix. */
export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",", 2)[1] ?? "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
