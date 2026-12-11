"use client";

import { useState } from "react";
import type { CareTeamMessage, MessageRequest, NurseNoteRequest } from "@/shared/types";
import { REPORT_AUDIO_MIME, VOICE_LANGUAGES, type TranscribeResponse } from "@/shared/voice";
import { blobToBase64 } from "@/frontend/components/tablet/report";
import { useRecorder } from "@/frontend/components/tablet/useRecorder";
import { toWav } from "@/frontend/components/tablet/wav";

/**
 * C10: Clinician voice-note composer.
 * Records English audio (16 kHz mono WAV) -> /api/transcribe so the clinician can check the transcript,
 * then sends { from, text, audioBase64, audioMimeType, language } to POST /api/patients/[id]/messages.
 * The clinician picks the language; it starts on the one the patient last checked in with.
 */
const LANGUAGE_NAMES: Record<(typeof VOICE_LANGUAGES)[number], string> = { en: "English", fr: "French", hi: "Hindi", pa: "Punjabi" };
type Lang = (typeof VOICE_LANGUAGES)[number];
const asLang = (code: string | undefined): Lang => (VOICE_LANGUAGES as readonly string[]).includes(code ?? "") ? (code as Lang) : "en";

export function CareTeamVoiceComposer({
  patientId,
  bed,
  patientLanguage,
  onSent,
  onClose,
}: {
  patientId: string;
  bed: string;
  patientLanguage?: string;
  onSent?: (msg: CareTeamMessage) => void;
  onClose?: () => void;
}) {
  const [to, setTo] = useState<"patient" | "nurse">("patient");
  const [language, setLanguage] = useState<Lang>(asLang(patientLanguage));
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
      if (to === "nurse") {
        // Staff to staff: English text only (a recording has already been transcribed into the box)
        if (!text.trim()) throw new Error("Type the note, or wait for the recording to be transcribed.");
        const res = await fetch(`/api/patients/${encodeURIComponent(patientId)}/nurse-notes`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: text.trim(), from: "Clinician" } satisfies NurseNoteRequest),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) throw new Error(data?.error ?? `Send failed (${res.status})`);
        setSent("Sent to the nurse. Their phone has been notified.");
      } else {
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
      }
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
    <form
      onSubmit={handleSend}
      aria-label={`Note about Bed ${bed}`}
      className="rounded-lg border border-[#e8d6cf] bg-[#fdf5f1] p-2.5"
    >
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex h-8 items-center rounded-lg border border-[#dfcac2] bg-[#f5e5df] p-0.5 text-[11px]" role="group" aria-label="Send to">
          <span className="px-2 text-[#6b5852]">To</span>
          {(["patient", "nurse"] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={to === v}
              onClick={() => {
                setTo(v);
                setSent(null);
              }}
              className={`h-full rounded-md px-3 font-semibold ${to === v ? "bg-[#fffbf9] text-[#241a17] shadow-xs" : "text-[#6b5852]"}`}
            >
              {v === "patient" ? "Patient" : "Nurse"}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          {to === "patient" && (
            <select
              aria-label="Patient's language"
              value={language}
              onChange={(e) => setLanguage(e.target.value as Lang)}
              className="h-8 rounded-lg border border-[#dfcac2] bg-[#fffbf9] px-2 text-[11px] font-medium text-[#3c241c]"
            >
              {VOICE_LANGUAGES.map((l) => (
                <option key={l} value={l}>
                  {LANGUAGE_NAMES[l]}
                  {l === asLang(patientLanguage) && patientLanguage ? " (patient's)" : ""}
                </option>
              ))}
            </select>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close voice note"
              className="rounded-md px-2 py-1 text-[11px] text-[#6b5852] hover:bg-[#f5e5df]"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      <div className="flex items-start gap-2.5">
        <button
          type="button"
          onClick={() => (rec.state === "recording" ? rec.stop() : rec.start())}
          className={`h-10 shrink-0 rounded-lg px-3.5 text-[11px] font-semibold transition ${
            rec.state === "recording"
              ? "bg-[#3c241c] text-[#fffbf9]"
              : "border border-[#dfcac2] bg-[#fffbf9] text-[#241a17] shadow-sm hover:bg-[#efe3dd]"
          }`}
        >
          {rec.state === "recording" ? `Stop (${rec.seconds}s)` : "Record"}
        </button>

        <textarea
          rows={2}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={
            transcribing
              ? "Transcribing recording…"
              : to === "nurse"
                ? "Record or type a note for the nurse…"
                : `Record or type in English. The patient gets it in ${LANGUAGE_NAMES[language]}…`
          }
          className="w-full rounded-lg border border-[#dfcac2] bg-[#fcf4f0] p-2.5 text-sm text-[#241a17] focus:border-[#3c241c] focus:bg-[#fffbf9] focus:outline-none"
        />
      </div>

      {rec.state === "blocked" && (
        <p className="mt-2 text-[11px] font-medium text-[#9a5b00]">Microphone unavailable or blocked. Type the update instead.</p>
      )}
      {error && <p className="mt-2 text-[11px] font-medium text-[#9a5b00]">{error}</p>}

      {sent && <div className="mt-2 rounded-lg bg-[#edf6f0] px-3 py-2 text-[11px] text-[#2d6344]">{sent}</div>}

      <div className="mt-2.5 flex justify-end">
        <button
          type="submit"
          disabled={(to === "nurse" ? !text.trim() : !text.trim() && !wavBase64) || sending || transcribing}
          className="h-10 rounded-lg bg-[#3c241c] px-4 text-sm font-semibold text-[#fffbf9] hover:bg-[#24140f] disabled:opacity-45"
        >
          {sending ? "Sending…" : to === "nurse" ? "Send to nurse" : `Send to patient in ${LANGUAGE_NAMES[language]}`}
        </button>
      </div>
    </form>
  );
}
