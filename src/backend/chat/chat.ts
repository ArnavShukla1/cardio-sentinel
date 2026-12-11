import type { ChatRequest, ChatResponse } from "@/shared/types";

/** Grounded chat with the pipeline's tools: predictWith (what-ifs), retrieve (citations), patient lookup. */
export async function chat(patientId: string, req: ChatRequest): Promise<ChatResponse> {
  throw new Error(`not implemented: chat (${patientId}, ${req.messages.length} messages)`);
}
