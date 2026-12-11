"use client";

import { useState } from "react";
import type { CareTeamMessage, MessageRequest } from "@/shared/types";
import { REPORT_AUDIO_MIME, VOICE_LANGUAGES, type TranscribeResponse } from "@/shared/voice";
import { blobToBase64 } from "@/frontend/components/tablet/report";
import { useRecorder } from "@/frontend/components/tablet/useRecorder";
import { toWav } from "@/frontend/components/tablet/wav";
import { MicIcon, SendIcon, StopIcon } from "@/frontend/components/tablet/TabletCheckIn";

/**
 * C10: Clinician voice note to the patient: record (or type), check the transcript, send.
 * Records English audio (16 kHz mono WAV) -> /api/transcribe, then sends { from, text, audioBase64, audioMimeType,
 * language } to POST /api/patients/[id]/messages, translated into the language the patient last checked in with.
 */
const LANGUAGE_NAMES: Record<(typeof VOICE_LANGUAGES)[number], string> = { en: "English", fr: "French", hi: "Hindi", pa: "Punjabi" };
type Lang = (typeof VOICE_LANGUAGES)[number];
const asLang = (code: string | undefined): Lang => (VOICE_LANGUAGES as readonly string[]).includes(code ?? "") ? (code as Lang) : "en";

export function CareTeamVoiceComposer({
  patientId,
  bed,
  patientLanguage,
  onSent,
}: {
  patientId: string;
  bed: string;
  patientLanguage?: string;
  onSent?: (msg: CareTeamMessage) => void;
}) {
  const language = asLang(patientLanguage);
  const [text, setText] = useState("");
  const [wavBase64, setWavBase64] = useState<string | null>(null);
  const [transcribing, setTranscribing] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);

  async function handleRecorded(blob: Blob) {
    setTranscribing(true);
    setError(null);
    try {
      const audioBase64 = await blobToBase64(await toWav(blob));
      setWavBase64(audioBase64);
      const res = await fetch("/api/transcribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ language: "en", audioBase64 }),
      });
      const data = res.ok ? ((await res.json()) as TranscribeResponse) : null;
      if (data && !data.unclear && data.text) {
        setText((typed) => typed.trim() || data.text); // never overwrite what the clinician typed meanwhile
      } else {
        setError("Could not clearly transcribe recording — edit below or record again.");
      }
    } catch {
      setError("Transcription unavailable — you can still type your update below.");
    } finally {
      setTranscribing(false);
    }
  }

  const rec = useRecorder(60, (r) => void handleRecorded(r.blob));

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if ((!text.trim() && !wavBase64) || sending || transcribing) return;
    setSending(true);
    setError(null);
    try {
        const res = await fetch(`/api/patients/${encodeURIComponent(patientId)}/messages`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            from: "Your doctor",
            text: text.trim() || undefined,
            audioBase64: wavBase64 ?? undefined,
            audioMimeType: wavBase64 ? REPORT_AUDIO_MIME : undefined,
            language,
          } satisfies MessageRequest),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) throw new Error(data?.error ?? `Send failed (${res.status})`);
        const msg = data as CareTeamMessage;
        setSent(`Delivered in ${LANGUAGE_NAMES[asLang(msg.language)]}: ${msg.translatedText}`);
        onSent?.(msg);
      setText("");
      setWavBase64(null);
      rec.reset();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send message");
    } finally {
      setSending(false);
    }
  }

  return (
    <form onSubmit={handleSend} aria-label={`Voice note to Bed ${bed}`}>
      {/* One-line field that grows with the text: Record stays top-left, Send bottom-right */}
      <div className="flex items-end gap-1.5 rounded-lg border border-[#d8d1c5] bg-[#f8f5ef] p-1.5 focus-within:border-[#3c241c] focus-within:bg-[#fffefb]">
        <button
          type="button"
          onClick={() => (rec.state === "recording" ? rec.stop() : rec.start())}
          aria-label={rec.state === "recording" ? `Stop recording (${rec.seconds}s)` : "Record"}
          title={rec.state === "recording" ? `Stop (${rec.seconds}s)` : "Record"}
          className={`grid h-8 w-8 shrink-0 self-start place-items-center rounded-md transition [&_svg]:h-4 [&_svg]:w-4 ${
            rec.state === "recording"
              ? "bg-[#3c241c] text-[#fffefb]"
              : "border border-[#d8d1c5] bg-[#fffefb] text-[#241a17] shadow-sm hover:bg-[#efe3dd]"
          }`}
        >
          {rec.state === "recording" ? <StopIcon /> : <MicIcon />}
        </button>
        <textarea
          rows={1}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={transcribing ? "Transcribing…" : `Record or type. The patient gets it in ${LANGUAGE_NAMES[language]}.`}
          className="field-sizing-content max-h-48 min-h-8 flex-1 resize-none bg-transparent px-1 py-1.5 text-sm leading-5 text-[#241a17] focus:outline-none"
        />
        <button
          type="submit"
          disabled={(!text.trim() && !wavBase64) || sending || transcribing}
          aria-label={sending ? "Sending" : "Send"}
          title="Send"
          className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-[#3c241c] text-[#fffefb] hover:bg-[#24140f] disabled:opacity-45 [&_svg]:h-4 [&_svg]:w-4"
        >
          <SendIcon />
        </button>
      </div>
      {rec.state === "blocked" && <p className="mt-2 text-[11px] font-medium text-[#9a5b00]">Microphone unavailable. Type instead.</p>}
      {error && <p className="mt-2 text-[11px] font-medium text-[#9a5b00]">{error}</p>}
      {sent && <p className="mt-2 text-[11px] text-[#2d6344]">{sent}</p>}
    </form>
  );
}
