"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { BodyRegionId } from "@/shared/bodyMap";
import type { CareTeamMessage, PatientReport } from "@/shared/types";
import { canSpeak, REPORT_AUDIO_MIME, type TranscribeResponse } from "@/shared/voice";
import { BodyMap } from "./BodyMap";
import { COPY, LANGUAGES, type Lang } from "./i18n";
import { blobToBase64, buildReport } from "./report";
import { useInbox, useReadAloud } from "./useInbox";
import { useRecorder } from "./useRecorder";
import { toWav } from "./wav";

const LOCALE: Record<Lang, string> = { en: "en-CA", fr: "fr-CA", hi: "hi-IN", pa: "pa-IN" };
const fmtDuration = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

function fmtClock(iso: string, lang: Lang): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString(LOCALE[lang] ?? undefined, {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

type AuditFilter = "all" | "team" | "you";

type AuditEntry =
  | { kind: "team"; at: string; id: string; message: CareTeamMessage }
  | { kind: "you"; at: string; id: string; report: PatientReport };

/**
 * Accessible Bedside Patient View:
 * - Top bar: Bed badge + large 4-language buttons (no wizard wall)
 * - Top spotlight: Latest note/voice message from the care team (large type, read-aloud, audio player)
 * - Middle: Large voice/text symptom check-in + clean clinical front/back body map
 * - Bottom: Chronological two-way Care Communication Log (audit trail of care team notes & patient check-ins)
 * - Never displays MI risk score or queue position.
 */
export function TabletCheckIn({ patientId, fontClass = "" }: { patientId: string; fontClass?: string }) {
  const [lang, setLang] = useState<Lang>("en");
  const [bed, setBed] = useState<string | null>(null);
  const [reports, setReports] = useState<PatientReport[]>([]);
  const [missing, setMissing] = useState(false);
  const [auditFilter, setAuditFilter] = useState<AuditFilter>("all");

  const [text, setText] = useState("");
  const [regions, setRegions] = useState<BodyRegionId[]>([]);
  const [heard, setHeard] = useState<"idle" | "checking" | "ok" | "unclear">("idle");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const wav = useRef<string | null>(null);
  const check = useRef(0);
  const langInitialized = useRef(false);
  const logRef = useRef<HTMLElement | null>(null);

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

  const refreshPatient = useCallback(async () => {
    try {
      const res = await fetch(`/api/patients/${encodeURIComponent(patientId)}`, { cache: "no-store" });
      if (!res.ok) {
        setMissing(true);
        return;
      }
      const p = (await res.json()) as {
        bed: string;
        language?: string;
        reports?: PatientReport[];
      };
      setBed(p.bed);
      setReports(p.reports ?? []);
      if (!langInitialized.current && p.language && LANGUAGES.some((l) => l.code === p.language)) {
        langInitialized.current = true;
        setLang(p.language as Lang);
      }
    } catch {
      // keep existing state on transient network hiccup
    }
  }, [patientId]);

  useEffect(() => {
    let live = true;
    const load = () => {
      fetch(`/api/patients/${encodeURIComponent(patientId)}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : Promise.reject()))
        .then((p: { bed: string; language?: string; reports?: PatientReport[] }) => {
          if (!live) return;
          setBed(p.bed);
          setReports(p.reports ?? []);
          if (!langInitialized.current && p.language && LANGUAGES.some((l) => l.code === p.language)) {
            langInitialized.current = true;
            setLang(p.language as Lang);
          }
        })
        .catch(() => {
          if (live && !bed) setMissing(true);
        });
    };
    load();
    const timer = setInterval(load, 8000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [patientId, bed]);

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
    langInitialized.current = true;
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
      void refreshPatient();
    } catch {
      setError(t.error);
    } finally {
      setSending(false);
    }
  }

  const latestMessage = inbox.messages.length > 0 ? inbox.messages[inbox.messages.length - 1] : null;
  const latestSpeak = latestMessage ? readAloudIn(latestMessage.language) : null;

  const auditEntries = useMemo<AuditEntry[]>(() => {
    const items: AuditEntry[] = [
      ...inbox.messages.map(
        (m): AuditEntry => ({ kind: "team", at: m.sentAt, id: `m:${m.id}`, message: m }),
      ),
      ...reports.map(
        (r): AuditEntry => ({ kind: "you", at: r.submittedAt, id: `r:${r.id}`, report: r }),
      ),
    ];
    items.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
    return items;
  }, [inbox.messages, reports]);

  const filteredAudit = useMemo(() => {
    if (auditFilter === "team") return auditEntries.filter((e) => e.kind === "team");
    if (auditFilter === "you") return auditEntries.filter((e) => e.kind === "you");
    return auditEntries;
  }, [auditEntries, auditFilter]);

  const canSend = Boolean(text.trim() || regions.length > 0) && heard !== "checking" && !sending;

  return (
    <div
      lang={lang}
      className={`${fontClass} flex min-h-dvh flex-col overflow-x-hidden bg-[#fcefea] text-[#241a17]`}
      style={{ fontFamily: "var(--font-tablet), var(--font-deva), var(--font-guru), system-ui, sans-serif" }}
    >
      {/* Top Bar: Large Bed Badge + Accessible Pixel Tonal 4-Language Switcher */}
      <header className="border-b border-[#e8d6cf] bg-[#f5e5df] px-4 py-3.5 sm:px-6 sm:py-4">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#3c241c] font-mono text-sm font-bold text-[#fffbf9]">
              CS
            </span>
            <span className="text-xl font-semibold tracking-tight text-[#241a17]">
              {bed ? t.bed.replace("{bed}", bed) : "Bedside tablet"}
            </span>
          </div>

          <div className="flex flex-wrap gap-2" role="group" aria-label={COPY.en.chooseLanguage}>
            {LANGUAGES.map((l) => (
              <button
                key={l.code}
                type="button"
                onClick={() => switchLanguage(l.code)}
                className={`min-h-[48px] rounded-xl border px-4 text-base font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8e4a36] sm:px-5 ${
                  lang === l.code
                    ? "border-[#e3b7a8] bg-[#fbdad0] text-[#3e1d13]"
                    : "border-[#e4d0c8] bg-[#fffbf9] text-[#4a322a] hover:border-[#cbb0a6] hover:bg-[#fdf5f1]"
                }`}
              >
                {l.name}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Main Bedside Workspace */}
      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-5 sm:px-6 sm:py-6">
        {missing ? (
          <div className="rounded-2xl border border-[#e8d6cf] bg-[#fffbf9] p-10 text-center text-xl text-[#5c433a]">
            {t.notFound}
          </div>
        ) : (
          <>
            {/* 1. Spotlight: Latest Note / Voice Update from Care Team */}
            <section
              aria-label={t.latestUpdateTitle}
              className="rounded-2xl border border-[#e8d6cf] bg-[#fffbf9] p-5 sm:p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#fbdad0] text-[#3e1d13]">
                    <SpeakerIcon />
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-semibold text-[#241a17] sm:text-xl">
                        {t.latestUpdateTitle}
                      </h2>
                      {latestMessage && (
                        <span className="rounded-md bg-[#fbdad0] px-2.5 py-0.5 text-xs font-semibold text-[#3e1d13]">
                          {t.latestBadge}
                        </span>
                      )}
                    </div>
                    {latestMessage && (
                      <p className="text-sm text-[#6b5852]">
                        <span className="font-semibold text-[#241a17]">{latestMessage.from}</span>
                        <span className="mx-1.5 text-[#baa49c]">·</span>
                        <span className="font-mono">{fmtClock(latestMessage.sentAt, lang)}</span>
                        {latestMessage.readAt && (
                          <>
                            <span className="mx-1.5 text-[#baa49c]">·</span>
                            <span>{t.seenAt.replace("{time}", fmtClock(latestMessage.readAt, lang))}</span>
                          </>
                        )}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {latestMessage && latestSpeak && (
                    <button
                      type="button"
                      onClick={() => latestSpeak(latestMessage.translatedText)}
                      className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#8e4a36] px-5 text-base font-semibold text-[#fffbf9] transition hover:bg-[#783c2a] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8e4a36]"
                    >
                      <SpeakerIcon />
                      <span>{t.readAloud}</span>
                    </button>
                  )}
                  {auditEntries.length > 0 && (
                    <button
                      type="button"
                      onClick={() => logRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
                      className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-[#dfcac2] bg-[#fffbf9] px-4 text-base font-semibold text-[#3c241c] transition hover:border-[#cbb0a6] hover:bg-[#f5e5df]"
                    >
                      <span>{t.viewHistory}</span>
                      <span className="rounded-md bg-[#f5e5df] px-2 py-0.5 font-mono text-sm text-[#4a322a]">
                        {auditEntries.length}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {latestMessage ? (
                <div lang={latestMessage.language} className="mt-4 space-y-4">
                  <p className="rounded-xl border border-[#eddcd6] bg-[#fcf4f0] px-5 py-4 text-xl leading-relaxed font-medium text-[#241a17] sm:text-[22px]">
                    {latestMessage.translatedText}
                  </p>

                  {latestMessage.hasAudio && (
                    <div className="rounded-xl border border-[#eddcd6] bg-[#f7ebe6] p-3.5">
                      <div className="mb-2 text-sm font-semibold text-[#4a322a]">{t.playRecording}</div>
                      <audio
                        controls
                        preload="none"
                        src={`/api/patients/${encodeURIComponent(patientId)}/messages/${encodeURIComponent(
                          latestMessage.id,
                        )}/audio`}
                        className="h-12 w-full"
                      />
                    </div>
                  )}
                </div>
              ) : (
                <p className="mt-3 text-base leading-relaxed text-[#6b5852] sm:text-lg">
                  {t.noMessagesYet}
                </p>
              )}
            </section>

            {/* 2. Primary Check-In Workspace: Voice/Text + Clinical Body Map */}
            <div className="grid items-start gap-6 lg:grid-cols-[1.05fr_0.95fr]">
              {/* Left: Large Voice + Text Symptom Input */}
              <section className="space-y-4 rounded-2xl border border-[#e8d6cf] bg-[#fffbf9] p-5 sm:p-6">
                <div>
                  <h1 className="text-xl font-semibold tracking-tight text-[#241a17] sm:text-2xl">
                    {t.feelTitle}
                  </h1>
                  <p className="mt-1 text-base text-[#6b5852]">{t.feelHint}</p>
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
                    className={`flex min-h-[80px] w-full items-center justify-center gap-3.5 rounded-2xl border-2 px-5 text-xl font-semibold transition active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8e4a36] ${
                      rec.state === "recording"
                        ? "border-[#b42318] bg-[#b42318] text-white"
                        : "border-[#d8a797] bg-[#fbdad0] text-[#3e1d13] hover:bg-[#f6cbc0]"
                    }`}
                  >
                    {rec.state === "recording" ? <StopIcon /> : <MicIcon />}
                    <span>
                      {rec.state === "recording"
                        ? `${t.listening} · ${fmtDuration(rec.seconds)}`
                        : t.tapToSpeak}
                    </span>
                  </button>
                ) : (
                  rec.state === "blocked" && (
                    <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-base font-medium text-amber-900">
                      {t.micBlocked}
                    </p>
                  )
                )}

                {heard === "checking" && (
                  <p className="text-base font-medium text-[#8e4a36]" aria-live="polite">
                    {t.checking}
                  </p>
                )}
                {heard === "unclear" && (
                  <p
                    className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-base text-amber-900"
                    aria-live="polite"
                  >
                    {t.unclear}
                  </p>
                )}

                <textarea
                  rows={4}
                  value={text}
                  onChange={(e) => {
                    setSent(false);
                    setError(null);
                    setText(e.target.value);
                  }}
                  placeholder={t.typePlaceholder}
                  aria-label={t.feelTitle}
                  className="w-full resize-y rounded-xl border border-[#dfcac2] bg-[#fcf4f0] p-4 text-lg leading-relaxed text-[#241a17] placeholder:text-[#9a837b] focus:border-[#8e4a36] focus:bg-[#fffbf9] focus:outline-none"
                />

                {error && (
                  <p
                    className="rounded-xl border border-[#e5b3ae] bg-[#fef3f2] px-4 py-3 text-base font-medium text-[#b42318]"
                    role="alert"
                  >
                    {error}
                  </p>
                )}

                {sent ? (
                  <div
                    role="status"
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#b7d9c3] bg-[#edf6f0] px-5 py-4 text-[#1d5230]"
                  >
                    <div className="space-y-0.5">
                      <div className="text-lg font-semibold">{t.sentTitle}</div>
                      <div className="text-base opacity-90">{t.sentBody}</div>
                    </div>
                    <button
                      type="button"
                      onClick={resetCheckIn}
                      className="min-h-[48px] rounded-xl border border-[#9ec8ad] bg-[#fffbf9] px-4 text-base font-semibold text-[#1d5230] transition hover:bg-stone-50"
                    >
                      {t.another}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={!canSend}
                    onClick={() => void handleSend()}
                    className="flex min-h-[64px] w-full items-center justify-center gap-2 rounded-2xl bg-[#8e4a36] px-6 text-lg font-semibold text-[#fffbf9] transition hover:bg-[#783c2a] disabled:opacity-45"
                  >
                    {sending ? t.sending : t.send}
                  </button>
                )}

                <p className="rounded-xl bg-[#f5e5df] px-4 py-3 text-center text-sm font-medium text-[#4a322a] sm:text-base">
                  {t.safety}
                </p>
              </section>

              {/* Right: Larger Accessible Clinical Body Map */}
              <section className="rounded-2xl border border-[#e8d6cf] bg-[#fffbf9] p-5 sm:p-6">
                <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-semibold tracking-tight text-[#241a17] sm:text-2xl">
                      {t.whereTitle}
                    </h2>
                    <p className="mt-1 text-base text-[#6b5852]">{t.whereHint}</p>
                  </div>
                  {regions.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setRegions([])}
                      className="min-h-[44px] shrink-0 rounded-xl border border-[#dfcac2] bg-[#fffbf9] px-4 text-sm font-semibold text-[#3c241c] transition hover:border-[#cbb0a6] hover:bg-[#f5e5df]"
                    >
                      {t.clear} ({regions.length})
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

            {/* 3. Two-Way Audit Trail: Care Communication Log */}
            <section
              ref={logRef}
              id="care-log"
              aria-label={t.historyTitle}
              className="rounded-2xl border border-[#e8d6cf] bg-[#fffbf9] p-5 sm:p-6"
            >
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#f5e5df] text-[#4a322a]">
                    <ClockIcon />
                  </span>
                  <h2 className="text-xl font-semibold tracking-tight text-[#241a17]">
                    {t.historyTitle}
                  </h2>
                </div>

                <div
                  className="inline-flex flex-wrap rounded-xl border border-[#e8d6cf] bg-[#f5e5df] p-1"
                  role="group"
                  aria-label={t.historyTitle}
                >
                  {(
                    [
                      ["all", `${t.filterAll} (${auditEntries.length})`],
                      ["team", `${t.filterTeam} (${inbox.messages.length})`],
                      ["you", `${t.filterYou} (${reports.length})`],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setAuditFilter(key)}
                      className={`min-h-[42px] rounded-lg px-3.5 text-sm font-semibold transition sm:px-4 ${
                        auditFilter === key
                          ? "bg-[#fbdad0] text-[#3e1d13]"
                          : "text-[#6b5852] hover:text-[#241a17]"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredAudit.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[#dfc8bf] bg-[#fcf4f0] px-5 py-7 text-center text-base text-[#6b5852]">
                  {t.historyEmpty}
                </p>
              ) : (
                <ol className="space-y-3">
                  {filteredAudit.map((entry) => {
                    if (entry.kind === "team") {
                      const m = entry.message;
                      const speak = readAloudIn(m.language);
                      const isNewestTeam = latestMessage?.id === m.id;
                      return (
                        <li
                          key={entry.id}
                          lang={m.language}
                          className="rounded-xl border border-[#ead9d2] bg-[#fcf4f0] p-4 sm:p-5"
                        >
                          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2 text-sm text-[#6b5852]">
                              <span className="rounded-md bg-[#3c241c] px-2.5 py-0.5 text-xs font-semibold text-[#fffbf9]">
                                {m.from}
                              </span>
                              <span className="font-mono font-medium text-[#4a322a]">
                                {fmtClock(m.sentAt, lang)}
                              </span>
                              {isNewestTeam && (
                                <span className="rounded-md bg-[#fbdad0] px-2 py-0.5 text-xs font-semibold text-[#3e1d13]">
                                  {t.latestBadge}
                                </span>
                              )}
                              {m.readAt && (
                                <span className="text-xs text-[#7b6760]">
                                  · {t.seenAt.replace("{time}", fmtClock(m.readAt, lang))}
                                </span>
                              )}
                            </div>

                            {speak && (
                              <button
                                type="button"
                                onClick={() => speak(m.translatedText)}
                                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-[#dfcac2] bg-[#fffbf9] px-3.5 text-sm font-semibold text-[#3c241c] transition hover:border-[#cbb0a6] hover:bg-[#f5e5df]"
                              >
                                <SpeakerIcon />
                                <span>{t.readAloud}</span>
                              </button>
                            )}
                          </div>

                          <p className="text-lg leading-relaxed text-[#241a17]">{m.translatedText}</p>

                          {m.hasAudio && (
                            <div className="mt-3">
                              <div className="mb-1.5 text-sm font-medium text-[#6b5852]">
                                {t.playRecording}
                              </div>
                              <audio
                                controls
                                preload="none"
                                src={`/api/patients/${encodeURIComponent(patientId)}/messages/${encodeURIComponent(
                                  m.id,
                                )}/audio`}
                                className="h-11 w-full"
                              />
                            </div>
                          )}
                        </li>
                      );
                    }

                    const r = entry.report;
                    return (
                      <li
                        key={entry.id}
                        className="rounded-xl border border-[#e8d6cf] bg-[#fffbf9] p-4 sm:p-5"
                      >
                        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2 text-sm text-[#6b5852]">
                            <span className="rounded-md bg-[#f5e5df] px-2.5 py-0.5 text-xs font-semibold text-[#4a322a]">
                              {t.youSent}
                            </span>
                            <span className="font-mono font-medium text-[#4a322a]">
                              {fmtClock(r.submittedAt, lang)}
                            </span>
                          </div>

                          <span className="inline-flex items-center gap-1.5 rounded-md border border-[#cfe2d6] bg-[#edf6f0] px-2.5 py-1 text-xs font-semibold text-[#275e3e]">
                            <CheckIcon />
                            <span>{t.receivedByTeam}</span>
                          </span>
                        </div>

                        {(r.originalText || r.englishText) && (
                          <p className="text-lg leading-relaxed text-[#241a17]">
                            {r.originalText || r.englishText}
                          </p>
                        )}

                        {r.bodyMap.length > 0 && (
                          <div className="mt-2.5 flex flex-wrap gap-2">
                            {r.bodyMap.map((regionId) => (
                              <span
                                key={regionId}
                                className="rounded-full border border-[#e5b3ae] bg-[#fef3f2] px-3 py-1 text-sm font-medium text-[#b42318]"
                              >
                                {t.regions[regionId as BodyRegionId] ?? regionId}
                              </span>
                            ))}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ol>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}

const svg = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;

const MicIcon = () => (
  <svg width="26" height="26" viewBox="0 0 24 24" {...svg} aria-hidden>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5 11a7 7 0 0 0 14 0M12 18v3M9 21h6" />
  </svg>
);

const StopIcon = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden>
    <rect x="6" y="6" width="12" height="12" rx="2.5" fill="currentColor" />
  </svg>
);

const SpeakerIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" {...svg} aria-hidden>
    <path d="M11 5 6 9H3v6h3l5 4z" />
    <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
  </svg>
);

const ClockIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" {...svg} aria-hidden>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </svg>
);

const CheckIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" {...svg} aria-hidden>
    <path d="M20 6 9 17l-5-5" />
  </svg>
);
