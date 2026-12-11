/** Speech to text with config.transcribeModel. */
export async function transcribe(audioBase64: string, language: string): Promise<string> {
  throw new Error(`not implemented: transcribe (${audioBase64.length}, ${language})`);
}

/** Translate with config.translateModel. Used both ways: patient -> English, confirmation -> patient. */
export async function translate(text: string, from: string, to: string): Promise<string> {
  throw new Error(`not implemented: translate (${text.length}, ${from}, ${to})`);
}
