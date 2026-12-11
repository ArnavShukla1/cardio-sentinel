"use client";

import { useEffect, useRef, useState } from "react";
import type { BodyRegionId } from "@/shared/bodyMap";
import type { CareTeamMessage } from "@/shared/types";
import { canSpeak, REPORT_AUDIO_MIME, type TranscribeResponse } from "@/shared/voice";
import { BodyMap } from "./BodyMap";
import { COPY, LANGUAGES, type Lang } from "./i18n";
import { blobToBase64, buildReport } from "./report";
import { useInbox, useReadAloud } from "./useInbox";
import { useRecorder } from "./useRecorder";
import { toWav } from "./wav";

const LOCALE: Record<Lang, string> = { en: "en-CA", fr: "fr-CA", hi: "hi-IN", pa: "pa-IN" };
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

function MessageCard({
  patientId,
  msg,
  t,
  readAloudIn,
}: {
  patientId: string;
  msg: CareTeamMessage;
  t: (typeof COPY)[Lang];
  readAloudIn: (lang: string) => ((text: string) => void) | null;
}) {
  const speak = readAloudIn(msg.language);
  const time = new Date(msg.sentAt).toLocaleTimeString(LOCALE[msg.language as Lang] ?? undefined, {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  return (
    <div lang={msg.language} className="rounded-xl border border-stone-200 bg-[#f7f6f3] p-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-medium text-stone-600">
          <b className="text-stone-900">{msg.from}</b> · {time}
        </div>
        {speak && (
          <button
            type="button"
            onClick={() => speak(msg.translatedText)}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-3 text-xs font-semibold text-white hover:bg-blue-800"
          >
            <SpeakerIcon /> {t.readAloud}
          </button>
        )}
      </div>

      <p className="text-[16px] leading-relaxed text-stone-900">{msg.translatedText}</p>

      {msg.hasAudio && (
        <div className="mt-3">
          <div className="mb-1 text-xs font-medium text-stone-500">{t.playRecording}</div>
          <audio
            controls
            preload="none"
            src={`/api/patients/${encodeURIComponent(patientId)}/messages/${encodeURIComponent(msg.id)}/audio`}
            className="h-9 w-full"
          />
        </div>
      )}
    </div>
  );
}

/**
 * Simplified single-screen Bedside Patient View:
 * - Top bar: Bed badge + instant 4-language switcher (no wizard wall)
 * - Left: Messages from your care team (live polled D4/D5 inbox) + Voice/Text symptom check-in
 * - Right: Interactive front & back anatomical body map (/body-map.jpg)
 * - No queue position or MI risk score is ever shown.
 */
export function TabletCheckIn({ patientId, fontClass = "" }: { patientId: string; fontClass?: string }) {
  const [lang, setLang] = useState<Lang>("en");
  const [bed, setBed] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);

  const [text, setText] = useState("");
  const [regions, setRegions] = useState<BodyRegionId[]>([]);
  const [heard, setHeard] = useState<"idle" | "checking" | "ok" | "unclear">("idle");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const wav = useRef<string | null>(null);
  const check = useRef(0);

  const inbox = useInbox(patientId);
  const readAloudIn = useReadAloud();

  // Mark incoming care-team messages read as soon as they appear on screen
  const unseenIds = inbox.unread.map((m) => m.id).join(",");
  useEffect(() => {
    if (unseenIds) inbox.markRead(unseenIds.split(","));
  }, [unseenIds, inbox]);

  useEffect(() => {
    return () => {
      if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
    };
  }, []);

  useEffect(() => {
    let live = true;
    fetch(`/api/patients/${encodeURIComponent(patientId)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((p: { bed: string; language?: string }) => {
        if (!live) return;
        setBed(p.bed);
        if (p.language && LANGUAGES.some((l) => l.code === p.language)) {
          setLang(p.language as Lang);
        }
      })
      .catch(() => {
        if (live) setMissing(true);
      });
    return () => {
      live = false;
    };
  }, [patientId]);

  async function checkRecording(blob: Blob) {
    const id = ++check.current;
    setHeard("checking");
    setSent(false);
    setError(null);
    try {
      const audioBase64 = await blobToBase64(await toWav(blob));
      if (id !== check.current) return;
      wav.current = audioBase64;
      const res = await fetch("/api/transcribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ language: lang, audioBase64 }),
      });
      const json = res.ok ? ((await res.json()) as TranscribeResponse) : null;
      if (id !== check.current) return;
      if (json && !json.unclear && json.text) {
        setText(json.text);
        setHeard("ok");
      } else {
        setHeard("unclear");
      }
    } catch {
      if (id === check.current) setHeard("unclear");
    }
  }

  const rec = useRecorder(60, (r) => void checkRecording(r.blob));
  const t = COPY[lang];
  const voiceSupported = canSpeak(lang) && rec.state !== "blocked";

  function switchLanguage(next: Lang) {
    if (next === lang) return;
    check.current++;
    wav.current = null;
    rec.reset();
    setHeard("idle");
    setLang(next);
  }

  function toggleRegion(id: BodyRegionId) {
    setSent(false);
    setError(null);
    setRegions((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function resetCheckIn() {
    check.current++;
    wav.current = null;
    rec.reset();
    setText("");
    setRegions([]);
    setHeard("idle");
    setSent(false);
    setError(null);
  }

  async function handleSend() {
    if (sending) return;
    setSending(true);
    setError(null);
    try {
      const recording = heard === "ok" && rec.recording ? rec.recording.blob : null;
      const audio = recording
        ? { base64: wav.current ?? (await blobToBase64(await toWav(recording))), mimeType: REPORT_AUDIO_MIME }
        : null;
      const body = buildReport({ language: lang, text, audio, bodyMap: regions });
      if (!body) {
        setError(t.emptyReport);
        return;
      }
      const res = await fetch(`/api/patients/${encodeURIComponent(patientId)}/updates`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error(String(res.status));
      setSent(true);
      wav.current = null;
      rec.reset();
      setHeard("idle");
    } catch {
      setError(t.error);
    } finally {
      setSending(false);
    }
  }

  const canSend = Boolean(text.trim() || regions.length > 0) && heard !== "checking" && !sending;

  return (
    <div
      lang={lang}
      className={`${fontClass} flex min-h-dvh flex-col bg-[#f2f1ed] text-[#1e1f21]`}
      style={{ fontFamily: "var(--font-tablet), var(--font-deva), var(--font-guru), system-ui, sans-serif" }}
    >
      {/* Top Bar: Bed + Instant Language Switcher */}
      <header className="border-b border-stone-200 bg-white px-5 py-3.5">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-stone-900 font-mono text-xs font-bold text-white">
              CS
            </span>
            <span className="text-base font-semibold text-stone-900">
              {bed ? t.bed.replace("{bed}", bed) : "Bedside tablet"}
            </span>
          </div>

          <div className="flex flex-wrap gap-2" role="group" aria-label={COPY.en.chooseLanguage}>
            {LANGUAGES.map((l) => (
              <button
                key={l.code}
                type="button"
                onClick={() => switchLanguage(l.code)}
                className={`h-10 rounded-xl border px-4 text-sm font-semibold transition ${
                  lang === l.code
                    ? "border-stone-900 bg-stone-900 text-white"
                    : "border-stone-300 bg-stone-50 text-stone-800 hover:bg-stone-100"
                }`}
              >
                {l.name}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Main Single-Screen Workspace */}
      <main className="mx-auto w-full max-w-5xl flex-1 px-5 py-5">
        {missing ? (
          <div className="rounded-2xl border border-stone-200 bg-white p-10 text-center text-lg text-stone-600">
            {t.notFound}
          </div>
        ) : (
          <div className="grid items-start gap-5 lg:grid-cols-[1.05fr_0.95fr]">
            {/* Left Column: Doctor Voice Notes + Symptom Check-In */}
            <div className="flex flex-col gap-5">
              {/* 1. Receiving Care-Team Voice Notes */}
              <section className="rounded-2xl border border-stone-200 bg-white p-5">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <SpeakerIcon />
                    <h2 className="text-base font-semibold text-stone-900">{t.messagesTitle}</h2>
                  </div>
                  <span className="rounded-full border border-stone-200 bg-stone-50 px-2.5 py-0.5 font-mono text-xs text-stone-600">
                    {inbox.messages.length}
                  </span>
                </div>

                {inbox.messages.length === 0 ? (
                  <p className="text-sm text-stone-500">
                    When your doctor or nurse sends a voice update, it appears here automatically.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {[...inbox.messages].reverse().map((m) => (
                      <MessageCard
                        key={m.id}
                        patientId={patientId}
                        msg={m}
                        t={t}
                        readAloudIn={readAloudIn}
                      />
                    ))}
                  </div>
                )}
              </section>

              {/* 2. Voice + Text Symptom Input */}
              <section className="space-y-3.5 rounded-2xl border border-stone-200 bg-white p-5">
                <div>
                  <h1 className="text-lg font-semibold text-stone-900">{t.feelTitle}</h1>
                  <p className="mt-0.5 text-sm text-stone-500">{t.feelHint}</p>
                </div>

                {voiceSupported ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSent(false);
                      setError(null);
                      if (rec.state === "recording") rec.stop();
                      else rec.start();
                    }}
                    className={`flex h-16 w-full items-center justify-center gap-3 rounded-2xl border-2 text-base font-semibold transition active:scale-[0.99] ${
                      rec.state === "recording"
                        ? "border-[#c83322] bg-[#c83322] text-white"
                        : "border-blue-700 bg-[#f0f4ff] text-blue-700 hover:bg-[#e3ebff]"
                    }`}
                  >
                    {rec.state === "recording" ? <StopIcon /> : <MicIcon />}
                    <span>
                      {rec.state === "recording"
                        ? `${t.listening} · ${fmt(rec.seconds)}`
                        : t.tapToSpeak}
                    </span>
                  </button>
                ) : (
                  rec.state === "blocked" && (
                    <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
                      {t.micBlocked}
                    </p>
                  )
                )}

                {heard === "checking" && (
                  <p className="text-sm font-medium text-blue-700" aria-live="polite">
                    {t.checking}
                  </p>
                )}
                {heard === "unclear" && (
                  <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900" aria-live="polite">
                    {t.unclear}
                  </p>
                )}

                <textarea
                  rows={3}
                  value={text}
                  onChange={(e) => {
                    setSent(false);
                    setError(null);
                    setText(e.target.value);
                  }}
                  placeholder={t.typePlaceholder}
                  aria-label={t.feelTitle}
                  className="w-full resize-y rounded-xl border border-stone-300 bg-[#faf9f6] p-3.5 text-base leading-relaxed text-stone-900 placeholder:text-stone-400 focus:border-blue-600 focus:bg-white focus:outline-none"
                />

                {error && (
                  <p className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700" role="alert">
                    {error}
                  </p>
                )}

                {sent ? (
                  <div
                    role="status"
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#a9d1b6] bg-[#eef5f0] px-4 py-3.5 text-[#1d5230]"
                  >
                    <div>
                      <div className="font-semibold">{t.sentTitle}</div>
                      <div className="text-xs opacity-85">{t.sentBody}</div>
                    </div>
                    <button
                      type="button"
                      onClick={resetCheckIn}
                      className="h-9 rounded-lg border border-[#a9d1b6] bg-white px-3 text-xs font-semibold text-[#1d5230] hover:bg-stone-50"
                    >
                      {t.another}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={!canSend}
                    onClick={() => void handleSend()}
                    className="flex h-13 w-full items-center justify-center gap-2 rounded-xl bg-blue-700 text-base font-semibold text-white transition hover:bg-blue-800 disabled:opacity-45"
                  >
                    {sending ? t.sending : t.send}
                  </button>
                )}

                <p className="pt-1 text-center text-xs text-stone-500">{t.safety}</p>
              </section>
            </div>

            {/* Right Column: Tap where it hurts (Anatomical Front & Back) */}
            <section className="rounded-2xl border border-stone-200 bg-white p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-stone-900">{t.whereTitle}</h2>
                  <p className="text-xs text-stone-500">{t.whereHint}</p>
                </div>
                {regions.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setRegions([])}
                    className="h-8 rounded-lg border border-stone-300 bg-white px-2.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                  >
                    Clear ({regions.length})
                  </button>
                )}
              </div>

              <BodyMap
                selected={regions}
                onToggle={toggleRegion}
                labels={t.regions}
                frontLabel={t.sideFront}
                backLabel={t.sideBack}
              />
            </section>
          </div>
        )}
      </main>
    </div>
  );
}

const svg = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;

const MicIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" {...svg} aria-hidden>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5 11a7 7 0 0 0 14 0M12 18v3M9 21h6" />
  </svg>
);

const StopIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden>
    <rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" />
  </svg>
);

const SpeakerIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" {...svg} aria-hidden>
    <path d="M11 5 6 9H3v6h3l5 4z" />
    <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
  </svg>
);
