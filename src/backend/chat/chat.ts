import { z } from "zod";
import type { Cohere } from "cohere-ai";
import type { Citation, ChatRequest, ChatResponse, CitedText, Patient } from "@/shared/types";
import { PatientFeatures, type PatientFeatures as PatientFeaturesType } from "@/shared/features";
import { config } from "@/backend/config";
import { co, responseText, withBackoff } from "@/backend/cohere/client";
import { getPatient } from "@/backend/store/store";
import { withUpdates } from "@/backend/pipeline/updates";
import { predictWith } from "@/backend/model/predict";
import { retrieve, type GuidelineChunk } from "@/backend/rag/retrieve";
import { driverText, patientFacts } from "@/backend/rag/analyze";

/** Chat errors the route maps onto a status; anything else is a 502 "chat failed". */
export class ChatError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

const MAX_TURNS = 20; // history the model sees, newest last
const MAX_TOOL_ROUNDS = 4; // then the model answers with toolChoice: NONE

const SYSTEM = (p: Patient) => `You are the assistant side of CardioSentinel, discussing a hospital patient's suspected myocardial infarction with their clinician. Answer briefly and clinically, using the patient record below, the conversation, and the guideline documents provided.
- Every what-if about this patient's data goes through the what_if tool. Report the probability and drivers exactly as the tool returns them; never estimate a probability yourself.
- Guideline claims must cite the documents. When the documents do not cover something, say so plainly instead of answering from memory.
- The Stage 1 model is diagnostic (is this an MI now), not prognostic: its drivers say what moved its estimate, not what caused the MI.
- You are not the treating physician: suggest, flag uncertainty, and leave decisions to the clinician.

Patient record:
${patientFacts(p)}`;

const TOOLS: Cohere.ToolV2[] = [
  {
    type: "function",
    function: {
      name: "what_if",
      description:
        "Re-run the Stage 1 MI model on this patient with hypothetical changes (a test result, an ECG finding, a new symptom). Pass the complete record JSON from the system prompt with your changes applied; return only the fields you change verbatim and keep the rest exactly as given.",
      parameters: {
        type: "object",
        properties: { record: { type: "object", description: "The patient record JSON with the hypothetical changes applied" } },
        required: ["record"],
      },
    },
  },
];

/** The what_if tool's arguments, validated: the model's record echo with changes, or an error string it can act on. */
export function whatIfOverrides(raw: string | Record<string, unknown> | undefined): Partial<PatientFeaturesType> | string {
  let args: unknown = raw;
  if (typeof raw === "string") {
    try {
      args = JSON.parse(raw);
    } catch {
      return "the arguments were not valid JSON; pass { record: <the patient record with your changes> }";
    }
  }
  const echo = z.object({ record: z.unknown() }).safeParse(args);
  if (!echo.success) return "pass { record: <the patient record with your changes> }";
  const parsed = PatientFeatures.partial().safeParse(echo.data.record);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    return `that is not the patient record from the prompt (${issues}); echo it with only your changes applied`;
  }
  return parsed.data;
}

/** The assistant's answer as one CitedText: guideline citations kept, deduped, mapped to their passages. */
export function toReply(
  content: { type: string; text?: string }[] | undefined,
  citations: Cohere.Citation[] | undefined,
  docs: GuidelineChunk[],
): CitedText {
  const byId = new Map(docs.map((d) => [d.id, d]));
  const out: Citation[] = [];
  // Offsets are into the text blocks only (responseText drops thinking), so skip thinking citations.
  for (const c of (citations ?? []).filter((c) => c.type === undefined || c.type === "TEXT_CONTENT")) {
    for (const s of c.sources ?? []) {
      const d = s.type === "document" && s.id ? byId.get(s.id) : undefined;
      if (!d) continue;
      const citation = { text: c.text ?? "", sourceId: d.id, source: `${d.source}, p. ${d.page}`, passage: d.text };
      if (!out.some((o) => o.sourceId === citation.sourceId && o.text === citation.text)) out.push(citation);
    }
  }
  return { text: responseText(content).trim(), citations: out };
}

/** Runs one tool call and returns its result as the tool message's content. Never throws into the loop. */
async function runTool(call: Cohere.ToolCallV2, patient: Patient, record: PatientFeaturesType): Promise<string> {
  if (call.function?.name !== "what_if") return JSON.stringify({ error: `unknown tool ${call.function?.name}` });
  const overrides = whatIfOverrides(call.function.arguments);
  if (typeof overrides === "string") return JSON.stringify({ error: overrides });
  try {
    const outcome = await predictWith(record, overrides);
    return JSON.stringify({
      probability: outcome.probability,
      previous: patient.model?.probability,
      tier: outcome.tier,
      topDrivers: outcome.topDrivers,
      imputedFields: outcome.imputedFields,
    });
  } catch (e) {
    return JSON.stringify({ error: `the model service failed: ${e instanceof Error ? e.message.split("\n")[0] : e}` });
  }
}

/**
 * Grounded chat with the pipeline's tools: the patient record in the system prompt, the guideline
 * passages as citable documents, and a what_if tool that re-runs the Stage 1 model on hypothetical
 * changes. One retrieval per question; the tool loop runs until the model answers (at most
 * MAX_TOOL_ROUNDS, then it is forced to answer without tools). No retrieval or no key for it
 * degrades to an uncited but still useful reply; a failed model call inside what_if is reported to
 * the model, which answers honestly instead of guessing.
 */
export async function chat(patientId: string, req: ChatRequest): Promise<ChatResponse> {
  const patient = getPatient(patientId);
  if (!patient) throw new ChatError(404, "patient not found");
  if (!patient.features || !patient.model) throw new ChatError(409, "patient has no scored record yet");
  const record = withUpdates(patient.features, patient.events);

  const history = req.messages.slice(-MAX_TURNS).map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));
  const last = req.messages.at(-1)?.content ?? "";
  const findings = patient.model.topDrivers.map(driverText).join("; ");
  const docs = await retrieve(`${last} ${findings}`, 6).catch((e) => {
    console.error(`chat ${patientId}: guideline retrieval failed`, e instanceof Error ? e.message.split("\n")[0] : e);
    return [] as GuidelineChunk[];
  });

  const messages: Cohere.ChatMessageV2[] = [{ role: "system", content: SYSTEM(patient) }, ...history];
  for (let round = 0; ; round++) {
    const answerNow = round >= MAX_TOOL_ROUNDS - 1;
    const res = await withBackoff(() =>
      co.chat(
        {
          model: config.chatModel,
          temperature: 0.2,
          messages,
          tools: TOOLS,
          ...(docs.length ? { documents: docs.map((d) => ({ id: d.id, data: { title: `${d.source}, ${d.section} (p. ${d.page})`, snippet: d.text } })) } : {}),
          ...(answerNow ? { toolChoice: "NONE" as const } : {}),
        },
        { timeoutInSeconds: 60 },
      ),
    );
    const msg = res.message;
    if (!msg.toolCalls?.length) return { reply: toReply(msg.content, msg.citations, docs) };
    messages.push({ role: "assistant", toolCalls: msg.toolCalls, toolPlan: msg.toolPlan, content: msg.content });
    for (const call of msg.toolCalls) messages.push({ role: "tool", toolCallId: call.id, content: await runTool(call, patient, record) });
  }
}
