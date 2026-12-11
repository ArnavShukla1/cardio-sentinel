"use client";

import { useState } from "react";
import type { CareTeamMessage, MessageRequest } from "@/shared/types";
import { REPORT_AUDIO_MIME, type TranscribeResponse } from "@/shared/voice";
import { blobToBase64 } from "@/frontend/components/tablet/report";
import { useRecorder } from "@/frontend/components/tablet/useRecorder";
import { toWav } from "@/frontend/components/tablet/wav";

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
  onSent?: (msg: CareTeamMessage) => void;
  onClose?: () => void;
}) {
  const [from, setFrom] = useState("Your doctor");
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
      className="border-t border-[#e8d6cf] bg-[#fffbf9] px-6 py-4 shadow-[0_-8px_24px_rgba(60,36,28,0.06)]"
    >
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-semibold text-[#241a17]">Voice note to Bed {bed}</span>
        <div className="flex items-center gap-2">
          <select
            aria-label="Sender role"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="h-8 rounded-lg border border-[#dfcac2] bg-[#fffbf9] px-2 text-xs font-medium text-[#3c241c]"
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
              className="rounded-md px-2 py-1 text-xs text-[#6b5852] hover:bg-[#f5e5df]"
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
              ? "bg-[#b42318] text-white"
              : "border border-[#dfcac2] bg-[#fbdad0] text-[#3e1d13] hover:bg-[#f6cbc0]"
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
          className="w-full rounded-lg border border-[#dfcac2] bg-[#fcf4f0] p-2.5 text-sm text-[#241a17] focus:border-[#8e4a36] focus:bg-[#fffbf9] focus:outline-none"
        />
      </div>

      {rec.state === "blocked" && (
        <p className="mt-2 text-xs font-medium text-[#b42318]">Microphone unavailable or blocked. Type the update instead.</p>
      )}
      {error && <p className="mt-2 text-xs font-medium text-[#b42318]">{error}</p>}

      {sentMsg && (
        <div className="mt-2 rounded-lg bg-[#edf6f0] px-3 py-2 text-xs text-[#275e3e]">
          <b>Delivered ({sentMsg.language}):</b> {sentMsg.translatedText}
        </div>
      )}

      <div className="mt-2.5 flex justify-end">
        <button
          type="submit"
          disabled={(!text.trim() && !wavBase64) || sending || transcribing}
          className="h-10 rounded-lg bg-[#8e4a36] px-4 text-sm font-semibold text-[#fffbf9] hover:bg-[#783c2a] disabled:opacity-45"
        >
          {sending ? "Translating & sending…" : "Send to patient tablet"}
        </button>
      </div>
    </form>
  );
}
