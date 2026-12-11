// Run: npx tsx src/backend/pipeline/patientReport.check.ts   (offline: English text needs no transcription or translation)
import assert from "node:assert/strict";
import type { Patient } from "@/shared/types";
import { getPatient, savePatient } from "@/backend/store/store";
import { acceptPatientReport, PatientReportUpdate, processPatientReport, reportNoteLine } from "./patientReport";
import type { PatientReportUpdate as Update } from "./patientReport";

// Accept (instant) then process (what runs after the response). No admission record here, so no re-score.
async function receive(id: string, update: Update) {
  const { patient, report } = acceptPatientReport(id, update);
  assert.equal(patient.reports.at(-1)!.englishText, "", "accepted before translation");
  await processPatientReport(id, report.id, update);
  return getPatient(id)!;
}

const base: Patient = {
  id: "check-pr", bed: "9Z", age: 61, sex: "M", admissionReason: "Fall", note: "61M admitted after a fall.",
  features: null, events: [], reports: [], riskHistory: [], model: null, analysis: null, alerts: [],
};

(async () => {
  // Validation
  assert.ok(!PatientReportUpdate.safeParse({ type: "patient_report", language: "en", bodyMap: [] }).success, "empty report rejected");
  assert.ok(!PatientReportUpdate.safeParse({ type: "patient_report", language: "en", bodyMap: ["bogus"] }).success, "unknown regions only = empty");
  assert.ok(PatientReportUpdate.safeParse({ type: "patient_report", language: "hi", text: "दर्द", bodyMap: [] }).success);

  // Note line
  const line = reportNoteLine({ id: "r", language: "hi", originalText: "x", englishText: "My chest hurts.", bodyMap: ["chest_center", "arm_left"], submittedAt: "2026-12-11T05:42:00Z" });
  assert.match(line, /^\[\d\d:\d\d patient report from the bedside tablet, translated from Hindi\] "My chest hurts\." Patient marked on the body map: .*chest.*arm/);
  assert.doesNotMatch(reportNoteLine({ id: "r", language: "en", originalText: "", englishText: "", bodyMap: ["jaw_neck"], submittedAt: "2026-12-11T05:42:00Z" }), /translated|""/);

  // A red-flag report: saved, on the timeline, in the note, and alerts at once
  savePatient(base);
  const p = await receive(base.id, { type: "patient_report", language: "en", text: "Crushing pain in my chest, spreading to my left arm", bodyMap: ["chest_center", "bogus", "chest_center"] });
  assert.equal(p.reports.length, 1);
  assert.deepEqual(p.reports[0].bodyMap, ["chest_center"]);
  assert.equal(p.reports[0].englishText, "Crushing pain in my chest, spreading to my left arm");
  assert.equal(p.events.at(-1)!.kind, "patient_report");
  assert.match(p.note, /^61M admitted after a fall\.\n\n\[\d\d:\d\d patient report from the bedside tablet\] "Crushing pain/);
  assert.equal(p.alerts.length, 1);
  assert.equal(p.alerts[0].reason, "red_flag");
  assert.match(p.alerts[0].message, /crushing chest pain.*pain spreading to arm or jaw/);

  // A calm report: saved, no alert
  const q = await receive(base.id, { type: "patient_report", language: "en", text: "No chest pain now, just tired", bodyMap: [] });
  assert.equal(q.reports.length, 2);
  assert.equal(q.alerts.length, 1, "no new alert");
  assert.equal(getPatient(base.id)!.reports.length, 2);
  console.log("patientReport.check ok");
})();
