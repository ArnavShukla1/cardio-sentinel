"use client";

import { useState } from "react";
import type { CareTeamMessage, MessageRequest } from "@/shared/types";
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
  const [from, setFrom] = useState("Your doctor");
  const [language, setLanguage] = useState<Lang>(asLang(patientLanguage));
  const [text, setText] = useState("");
  const [wavBase64, setWavBase64] = useState<string | null>(null);
  const [transcribing, setTranscribing] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentMsg, setSentMsg] = useState<CareTeamMessage | null>(null);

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
          from: from.trim() || undefined,
          text: text.trim() || undefined,
          audioBase64: wavBase64 ?? undefined,
          audioMimeType: wavBase64 ? REPORT_AUDIO_MIME : undefined,
          language,
        } satisfies MessageRequest),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error ?? `Send failed (${res.status})`);
      }
      const msg = data as CareTeamMessage;
      setSentMsg(msg);
      setText("");
      setWavBase64(null);
      rec.reset();
      onSent?.(msg);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send message");
    } finally {
      setSending(false);
    }
  }

  return (
    <form
      onSubmit={handleSend}
      className="rounded-lg border border-stone-200 bg-stone-50 p-3.5"
    >
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-semibold text-stone-900">Send a note to Bed {bed}</span>
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-1.5 text-xs text-stone-600">
            In
            <select
              aria-label="Patient's language"
              value={language}
              onChange={(e) => setLanguage(e.target.value as Lang)}
              className="h-8 rounded-lg border border-stone-300 bg-white px-2 text-xs font-medium text-stone-800"
            >
              {VOICE_LANGUAGES.map((l) => (
                <option key={l} value={l}>
                  {LANGUAGE_NAMES[l]}
                  {l === asLang(patientLanguage) && patientLanguage ? " (patient's)" : ""}
                </option>
              ))}
            </select>
          </label>
          <select
            aria-label="Sender role"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="h-8 rounded-lg border border-stone-300 bg-white px-2 text-xs font-medium text-stone-800"
          >
            <option value="Your doctor">Your doctor</option>
            <option value="Your nurse">Your nurse</option>
            <option value="Your care team">Your care team</option>
          </select>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close voice note"
              className="rounded-md px-2 py-1 text-xs text-stone-500 hover:bg-stone-100"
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
          className={`h-10 shrink-0 rounded-lg px-3.5 text-xs font-semibold transition ${
            rec.state === "recording"
              ? "bg-[#c83322] text-white"
              : "border border-stone-300 bg-stone-50 text-stone-900 hover:bg-stone-100"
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
              : `Record or type a plain-language update in English (sent to the tablet in ${LANGUAGE_NAMES[language]})…`
          }
          className="w-full rounded-lg border border-stone-300 bg-white p-2.5 text-sm text-stone-900 focus:border-blue-600 focus:outline-none"
        />
      </div>

      {rec.state === "blocked" && (
        <p className="mt-2 text-xs font-medium text-red-700">Microphone unavailable or blocked. Type the update instead.</p>
      )}
      {error && <p className="mt-2 text-xs font-medium text-red-700">{error}</p>}

      {sentMsg && (
        <div className="mt-2 rounded-lg bg-[#eef5f0] px-3 py-2 text-xs text-[#245c39]">
          <b>Delivered ({sentMsg.language}):</b> {sentMsg.translatedText}
        </div>
      )}

      <div className="mt-2.5 flex justify-end">
        <button
          type="submit"
          disabled={(!text.trim() && !wavBase64) || sending || transcribing}
          className="h-10 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-45"
        >
          {sending ? "Translating & sending…" : `Send in ${LANGUAGE_NAMES[language]}`}
        </button>
      </div>
    </form>
  );
}
