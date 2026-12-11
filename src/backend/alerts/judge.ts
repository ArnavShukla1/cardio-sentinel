import { z } from "zod";
import type { Patient, PatientReport } from "@/shared/types";
import { co, responseText, withBackoff } from "@/backend/cohere/client";
import { config } from "@/backend/config";
import { bodyMapToNote } from "@/shared/bodyMap";
import { riskLevel } from "@/shared/risk";

const Decision = z.object({ alert: z.boolean(), reason: z.string() });

const SYSTEM = `You are a cautious ward nurse reviewing a new message a hospital patient sent from their bedside tablet.
Decide whether the care team should be alerted now to assess the patient for a possible heart attack (MI/ACS),
judging the message together with the patient's MI risk, record and guideline reasoning.
Alert for new or worsening symptoms that could be cardiac ischemia (chest, arm, jaw, neck, back or upper abdominal
discomfort, breathlessness, sweating, nausea, faintness, palpitations, a sense of doom), especially at elevated or
high risk. Do not alert for clearly unrelated requests or symptoms that are improving or denied.
Reply as JSON: {"alert": true|false, "reason": "<one short sentence for the nurse, citing the patient's words>"}.`;

const { $schema, ...JSON_SCHEMA } = z.toJSONSchema(Decision); // Cohere rejects $schema
void $schema;

/**
 * LLM judge for a patient report: should the care team be alerted, beyond the fixed rules (risk threshold and red-flag
 * words)? Returns the reason to show, or null for no alert. It can only add an alert, never suppress one. Throws on a
 * Cohere failure; the caller logs it (the fixed rules still ran).
 */
export async function judgeReport(p: Patient, report: PatientReport): Promise<string | null> {
  const words = [report.englishText, bodyMapToNote(report.bodyMap)].filter(Boolean).join(" ");
  if (!words) return null;
  const a = p.analysis;
  const facts = [
    `Admission reason: ${p.admissionReason ?? "unknown"}. Age ${p.age ?? "?"}, sex ${p.sex ?? "?"}.`,
    p.model ? `MI risk from the model: ${Math.round(p.model.probability * 100)}% (${riskLevel(p.model.probability)}).` : "MI risk: not scored yet.",
    `Record: ${p.features?.complaint_text ?? ""}`,
    a?.whyMi.length ? `Guideline points for MI: ${a.whyMi.map((x) => x.text).join(" ")}` : "",
    a?.whyNotMi.length ? `Guideline points against MI: ${a.whyNotMi.map((x) => x.text).join(" ")}` : "",
    `New patient message: "${words}"`,
  ].filter(Boolean).join("\n");
  const res = await withBackoff(() =>
    co.chat(
      {
        model: config.chatModel,
        temperature: 0,
        messages: [{ role: "system", content: SYSTEM }, { role: "user", content: facts }],
        responseFormat: { type: "json_object", jsonSchema: JSON_SCHEMA },
      },
      { timeoutInSeconds: 30 },
    ),
  );
  const d = Decision.parse(JSON.parse(responseText(res.message.content)));
  return d.alert ? d.reason.trim() || "Patient report may be cardiac" : null;
}
