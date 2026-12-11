import type { Alert, Patient } from "@/shared/types";

/** Twilio SMS with bed, risk, top driver and suggested next test. smsDelivered=false -> in-app toast. */
export async function sendAlert(patient: Patient, reason: Alert["reason"]): Promise<Alert> {
  throw new Error(`not implemented: sendAlert (${patient.id}, ${reason})`);
}
