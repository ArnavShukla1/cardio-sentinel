"use client";

import { useState } from "react";
import { REPORT_AUDIO_MIME, type TranscribeResponse } from "@/shared/voice";
import { blobToBase64 } from "@/frontend/components/tablet/report";
import { useRecorder } from "@/frontend/components/tablet/useRecorder";
import { toWav } from "@/frontend/components/tablet/wav";

/** Matches CareTeamMessage in PR #16 (lane-d/messages-contract). */
export interface SentCareTeamMessage {
  id: string;
  from: string;
  originalText: string;
  language: string;
  translatedText: string;
  hasAudio: boolean;
  sentAt: string;
  readAt: string | null;
}

/**
 * C10: Clinician voice-note composer.
 * Records English audio (16 kHz mono WAV) -> /api/transcribe so the clinician can check the transcript,
 * then sends { from, text, audioBase64, audioMimeType } to POST /api/patients/[id]/messages (PR #17).
 */
export function CareTeamVoiceComposer({
  patientId,
  bed,
  onSent,
  onClose,
}: {
  patientId: string;
  bed: string;
  onSent?: (msg: SentCareTeamMessage) => void;
  onClose?: () => void;
}) {
  const [from, setFrom] = useState("Your doctor");
  const [text, setText] = useState("");
  const [wavBase64, setWavBase64] = useState<string | null>(null);
  const [transcribing, setTranscribing] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentMsg, setSentMsg] = useState<SentCareTeamMessage | null>(null);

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
        setText(data.text);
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
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(
          res.status === 404
            ? "Messages backend (PR #17) is not merged yet."
            : data?.error ?? `Send failed (${res.status})`,
        );
      }
      const msg = data as SentCareTeamMessage;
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
      className="border-t-2 border-stone-900 bg-white px-6 py-4 shadow-[0_-8px_24px_rgba(0,0,0,0.06)]"
    >
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-semibold text-stone-900">Voice note to Bed {bed}</span>
        <div className="flex items-center gap-2">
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
              : "Record or type a plain-language update (auto-translated to patient's tablet language)…"
          }
          className="w-full rounded-lg border border-stone-300 bg-white p-2.5 text-sm text-stone-900 focus:border-blue-600 focus:outline-none"
        />
      </div>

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
          {sending ? "Translating & sending…" : "Send to patient tablet"}
        </button>
      </div>
    </form>
  );
}
