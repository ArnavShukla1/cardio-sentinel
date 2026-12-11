import { ALERT_THRESHOLD } from "@/shared/risk";

export const config = {
  chatModel: process.env.COHERE_CHAT_MODEL ?? "command-a-plus-05-2026",
  embedModel: process.env.COHERE_EMBED_MODEL ?? "embed-v5.0-pro",
  rerankModel: process.env.COHERE_RERANK_MODEL ?? "rerank-v5.0-pro",
  parseModel: process.env.COHERE_PARSE_MODEL ?? "parse-v5.0",
  translateModel: process.env.COHERE_TRANSLATE_MODEL ?? "north-small-translate-1.0",
  transcribeModel: process.env.COHERE_TRANSCRIBE_MODEL ?? "cohere-transcribe-03-2026",
  modelPath: process.env.EXPORTED_MODEL_PATH ?? "./models/stage1_model.json",
  alertThreshold: ALERT_THRESHOLD, // one source of truth in shared/risk.ts
  uncertaintyBand: 0.1, // "why it may not be MI" is highlighted within this distance of the threshold
  rerunRiskDelta: 0.05, // LLM sections re-run when risk moves this much
  debounceMs: 5000,
};
