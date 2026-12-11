import type { Alert, Patient } from "@/shared/types";

/** Create an in-app alert (shown as a toast, pinned until acknowledged) with bed, risk, top driver and suggested next test. */
export function createAlert(patient: Patient, reason: Alert["reason"]): Alert {
  throw new Error(`not implemented: createAlert (${patient.id}, ${reason})`);
}
