"use client";

import { useId, useRef, useState } from "react";
import type { CareTeamMessage, MessageRequest, NurseNote, NurseNoteRequest } from "@/shared/types";
import { REPORT_AUDIO_MIME, VOICE_LANGUAGES, type TranscribeResponse } from "@/shared/voice";
import { blobToBase64 } from "@/frontend/components/tablet/report";
import { useRecorder } from "@/frontend/components/tablet/useRecorder";
import { toWav } from "@/frontend/components/tablet/wav";
import { MicIcon, SendIcon, StopIcon } from "@/frontend/components/tablet/TabletCheckIn";

/**
 * Quick clinician voice & text note composer.
 * Always open (no extra modal/toggle step): pick Patient or Nurse, tap Record voice (or type), and send.
 * - Patient: records 16 kHz mono WAV -> /api/transcribe -> POST /api/patients/[id]/messages (auto-translated).
 * - Nurse: records 16 kHz mono WAV -> /api/transcribe -> POST /api/patients/[id]/nurse-notes (English).
 */
const LANGUAGE_NAMES: Record<(typeof VOICE_LANGUAGES)[number], string> = {
  en: "English",
  fr: "French",
  hi: "Hindi",
  pa: "Punjabi",
};
type Lang = (typeof VOICE_LANGUAGES)[number];
type Recipient = "patient" | "nurse";

const asLang = (code: string | undefined): Lang =>
  (VOICE_LANGUAGES as readonly string[]).includes(code ?? "") ? (code as Lang) : "en";

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export function CareTeamVoiceComposer({
  patientId,
  bed,
  patientLanguage,
  onSent,
  onNurseNoteSent,
}: {
  patientId: string;
  bed: string;
  patientLanguage?: string;
  onSent?: (msg: CareTeamMessage) => void;
  onNurseNoteSent?: (note: NurseNote) => void;
}) {
  const defaultLang = asLang(patientLanguage);
  const [recipient, setRecipient] = useState<Recipient>("patient");
  const [language, setLanguage] = useState<Lang>(defaultLang);
  const [text, setText] = useState("");
  const [wavBase64, setWavBase64] = useState<string | null>(null);
  const [transcribing, setTranscribing] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);

  const formRef = useRef<HTMLFormElement>(null);
  const textareaId = useId();
  const langSelectId = useId();

  async function handleRecorded(blob: Blob) {
    setTranscribing(true);
    setError(null);
    setSent(null);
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
        setText((prev) => (prev.trim() ? `${prev.trim()} ${data.text}` : data.text));
      } else {
        setError("Could not clearly transcribe the recording. Edit the note below or record again.");
      }
    } catch {
      setError("Transcription unavailable. You can still type your note below.");
    } finally {
      setTranscribing(false);
    }
  }

  const rec = useRecorder(60, (r) => void handleRecorded(r.blob));
  const isRecording = rec.state === "recording";

  function clearRecording() {
    setWavBase64(null);
    rec.reset();
  }

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (sending || transcribing || isRecording) return;
    if (recipient === "nurse" && !text.trim()) return;
    if (recipient === "patient" && !text.trim() && !wavBase64) return;

    setSending(true);
    setError(null);
    setSent(null);
    try {
      if (recipient === "nurse") {
        const res = await fetch(`/api/patients/${encodeURIComponent(patientId)}/nurse-notes`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: text.trim(),
            from: "Clinician",
          } satisfies NurseNoteRequest),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) throw new Error(data?.error ?? `Send failed (${res.status})`);
        setSent("Sent to the nurse station.");
        onNurseNoteSent?.(data as NurseNote);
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
        setSent(
          msg.language !== "en"
            ? `Delivered to patient in ${LANGUAGE_NAMES[asLang(msg.language)]}: “${msg.translatedText}”`
            : "Delivered to the patient’s bedside tablet.",
        );
        onSent?.(msg);
      }
      setText("");
      setWavBase64(null);
      rec.reset();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send note.");
    } finally {
      setSending(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      // IME-safe check (including Safari's keyCode 229 fallback)
      if (e.nativeEvent.isComposing || e.keyCode === 229) return;
      formRef.current?.requestSubmit();
    }
  }

  const canSend =
    !sending &&
    !transcribing &&
    !isRecording &&
    (recipient === "nurse" ? Boolean(text.trim()) : Boolean(text.trim() || wavBase64));

  const sendLabel = sending
    ? "Sending…"
    : recipient === "nurse"
      ? "Send to nurse"
      : language === "en"
        ? "Send to patient"
        : `Send in ${LANGUAGE_NAMES[language]}`;

  return (
    <form
      ref={formRef}
      onSubmit={handleSend}
      aria-label={`Quick voice or text note for Bed ${bed}`}
      className="space-y-3.5"
    >
      {/* Recipient toggle + language selector */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div
          className="inline-grid flex-1 grid-cols-2 rounded-xl border border-[#e3ddd3] bg-[#f3efe8] p-1"
          role="group"
          aria-label="Send note to"
        >
          {(
            [
              ["patient", "Patient"],
              ["nurse", "Nurse"],
            ] as const
          ).map(([value, label]) => {
            const active = recipient === value;
            return (
              <button
                key={value}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setRecipient(value);
                  setError(null);
                  setSent(null);
                }}
                className={`min-h-[40px] rounded-lg px-3.5 text-[15px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3c241c] ${
                  active
                    ? "bg-[#fffefb] text-[#241a17] shadow-xs"
                    : "text-[#5c4b45] hover:text-[#241a17]"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {recipient === "patient" ? (
          <div className="flex items-center gap-1.5">
            <label htmlFor={langSelectId} className="sr-only">
              Patient language
            </label>
            <select
              id={langSelectId}
              value={language}
              onChange={(e) => setLanguage(e.target.value as Lang)}
              className="h-12 rounded-xl border border-[#d8d1c5] bg-[#fffefb] px-3 text-[15px] font-medium text-[#241a17] transition hover:border-[#b8a99e] focus-visible:border-[#3c241c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3c241c]/20"
            >
              {VOICE_LANGUAGES.map((l) => (
                <option key={l} value={l}>
                  {LANGUAGE_NAMES[l]}
                  {l === defaultLang && patientLanguage ? " (patient)" : ""}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <span className="px-1 text-[13px] font-medium text-[#5c4b45]">Nurse station · English</span>
        )}
      </div>

      {/* Prominent one-tap voice record control */}
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={() => (isRecording ? rec.stop() : rec.start())}
          disabled={transcribing || sending}
          aria-pressed={isRecording}
          className={`flex min-h-[52px] flex-1 items-center justify-center gap-2.5 rounded-xl px-4 text-base font-semibold transition active:translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3c241c] focus-visible:ring-offset-2 disabled:opacity-55 [&_svg]:h-5 [&_svg]:w-5 ${
            isRecording
              ? "bg-[#b42318] text-[#fffefb] hover:bg-[#991b12]"
              : "border border-[#d6ccc0] bg-[#f8f5ef] text-[#241a17] hover:border-[#3c241c] hover:bg-[#f2ece3]"
          }`}
        >
          {isRecording ? (
            <>
              <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#fffefb]" aria-hidden />
              <StopIcon />
              <span>Stop recording · {formatTimer(rec.seconds)}</span>
            </>
          ) : transcribing ? (
            <>
              <span
                className="h-4 w-4 animate-spin rounded-full border-2 border-[#cfc5ba] border-t-[#3c241c]"
                aria-hidden
              />
              <span>Transcribing voice note…</span>
            </>
          ) : (
            <>
              <MicIcon />
              <span>{wavBase64 ? "Record again" : "Record voice note"}</span>
            </>
          )}
        </button>
      </div>

      {/* Voice clip ready chip */}
      {wavBase64 && !isRecording && !transcribing && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-[#cde0d4] bg-[#f2f8f4] px-3.5 py-2 text-[13px] font-medium text-[#24593a]">
          <span>
            Voice recorded{recipient === "patient" ? " · Audio + transcript attached" : " · Transcribed below"}
          </span>
          <button
            type="button"
            onClick={clearRecording}
            className="rounded-md px-2 py-1 text-[13px] font-semibold text-[#24593a] hover:bg-[#e1efe6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#24593a]"
          >
            Remove audio
          </button>
        </div>
      )}

      {/* Editable auto-growing note textarea */}
      <div>
        <label htmlFor={textareaId} className="sr-only">
          {recipient === "nurse" ? "Note for the nurse" : `Note for the patient in ${LANGUAGE_NAMES[language]}`}
        </label>
        <textarea
          id={textareaId}
          name="note"
          rows={2}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            if (error) setError(null);
          }}
          onKeyDown={handleKeyDown}
          enterKeyHint="send"
          placeholder={
            transcribing
              ? "Transcribing your voice note…"
              : recipient === "nurse"
                ? "Or type instructions for the nurse…"
                : `Or type a note — patient receives it in ${LANGUAGE_NAMES[language]}…`
          }
          className="field-sizing-content min-h-[84px] max-h-56 w-full resize-none rounded-xl border border-[#d8d1c5] bg-[#fffefb] px-3.5 py-3 text-base leading-relaxed text-[#241a17] placeholder:text-[#7c6a63] focus:border-[#3c241c] focus:outline-none focus:ring-2 focus:ring-[#3c241c]/15"
        />
      </div>

      {/* Primary action */}
      <div className="flex items-center justify-between gap-3">
        <span className="text-[13px] text-[#6b5852]">Press Enter to send</span>
        <button
          type="submit"
          disabled={!canSend}
          className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#3c241c] px-5 text-[15px] font-semibold text-[#fffefb] transition hover:bg-[#2a1812] active:translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3c241c] focus-visible:ring-offset-2 disabled:opacity-45 [&_svg]:h-4 [&_svg]:w-4"
        >
          <SendIcon />
          <span>{sendLabel}</span>
        </button>
      </div>

      {/* Live status feedback */}
      {rec.state === "blocked" && (
        <p role="status" className="rounded-xl border border-[#ecd39b] bg-[#fdf6e7] px-3.5 py-2.5 text-sm font-medium text-[#8a4f00]">
          Microphone access is blocked. Type your note above instead.
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-xl border border-[#ecd39b] bg-[#fdf6e7] px-3.5 py-2.5 text-sm font-medium text-[#8a4f00]">
          {error}
        </p>
      )}
      {sent && (
        <p role="status" className="rounded-xl border border-[#b9d6c3] bg-[#edf6f0] px-3.5 py-2.5 text-sm font-medium text-[#24593a]">
          {sent}
        </p>
      )}
    </form>
  );
}
