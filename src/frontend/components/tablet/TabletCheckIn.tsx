"use client";

// Language picker, voice check-in, body map, translated confirmation. No queue position.
import { useEffect, useRef, useState } from "react";
import type { BodyRegionId } from "@/shared/bodyMap";
import { BodyMap, type Side } from "./BodyMap";
import { COPY, LANGUAGES, type Lang } from "./i18n";
import { canSpeak, REPORT_AUDIO_MIME, type TranscribeResponse } from "@/shared/voice";
import { blobToBase64, buildReport } from "./report";
import { useRecorder } from "./useRecorder";
import { EnvelopeIcon, Inbox, InboxBanner } from "./Inbox";
import { useInbox } from "./useInbox";
import { toWav } from "./wav";

type Step = "language" | "feel" | "where" | "review" | "sent";
const STEPS: Step[] = ["feel", "where", "review"];

const ink = "text-[#2B2622]";
const muted = "text-[#7D7168]";
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export function TabletCheckIn({ patientId, fontClass = "" }: { patientId: string; fontClass?: string }) {
  const [lang, setLang] = useState<Lang>("en");
  const [step, setStep] = useState<Step>("language");
  const [bed, setBed] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const [typingChosen, setTyping] = useState(false);
  const [text, setText] = useState("");
  const [side, setSide] = useState<Side>("front");
  const [regions, setRegions] = useState<BodyRegionId[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // After each recording the tablet asks what Cohere heard and shows it to the patient to confirm or correct
  const [heard, setHeard] = useState<"idle" | "checking" | "ok" | "unclear">("idle");
  const wav = useRef<string | null>(null); // the converted recording, reused when sending
  const check = useRef(0); // ignore a transcript that arrives after the patient recorded again
  async function checkRecording(blob: Blob) {
    const id = ++check.current;
    setHeard("checking");
    setText("");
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
      } else setHeard("unclear");
    } catch {
      if (id === check.current) setHeard("unclear");
    }
  }
  const rec = useRecorder(60, (r) => void checkRecording(r.blob));
  const t = COPY[lang];
  const inbox = useInbox(patientId);
  const [inboxOpen, setInboxOpen] = useState(false);
  const voice = canSpeak(lang); // the transcriber only handles some languages (shared/voice.ts); the rest type
  const typing = typingChosen || !voice || rec.state === "blocked"; // or no microphone

  const redo = () => {
    check.current++;
    wav.current = null;
    rec.reset();
    setText("");
    setHeard("idle");
  };

  useEffect(() => {
    fetch(`/api/patients/${encodeURIComponent(patientId)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((p: { bed: string; language?: string }) => {
        setBed(p.bed);
        // A returning patient starts in the language they last checked in with
        const known = LANGUAGES.find((l) => l.code === p.language);
        if (known) setLang(known.code);
      })
      .catch(() => setMissing(true));
  }, [patientId]);


  const toggle = (id: BodyRegionId) => setRegions((r) => (r.includes(id) ? r.filter((x) => x !== id) : [...r, id]));
  const go = (s: Step) => {
    setError(null);
    if (rec.state === "recording") rec.stop();
    setStep(s);
  };
  const restart = () => {
    redo();
    setRegions([]);
    setTyping(false);
    setSide("front");
    go("feel");
  };

  async function send() {
    setSending(true);
    setError(null);
    try {
      // Voice: text is the transcript the patient confirmed; the recording goes along for the record.
      // An unclear recording is not sent at all.
      const recording = !typing && heard === "ok" && rec.recording ? rec.recording.blob : null;
      const audio = recording ? { base64: wav.current ?? (await blobToBase64(await toWav(recording))), mimeType: REPORT_AUDIO_MIME } : null;
      const body = buildReport({ language: lang, text, audio, bodyMap: regions });
      if (!body) return setError(t.emptyReport);
      const res = await fetch(`/api/patients/${encodeURIComponent(patientId)}/updates`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error(String(res.status));
      setStep("sent");
    } catch {
      setError(t.error);
    } finally {
      setSending(false);
    }
  }

  const hasWords = text.trim() || (!typing && heard === "checking");
  const stepIndex = STEPS.indexOf(step);

  return (
    <div
      lang={lang}
      className={`${fontClass} flex min-h-dvh flex-col bg-[#FBF7F2] ${ink}`}
      style={{ fontFamily: "var(--font-tablet), var(--font-deva), var(--font-guru), system-ui, sans-serif" }}
    >
      <header className="flex items-center justify-between px-6 pb-2 pt-5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F6DCD2] text-[#B24A32]">
            <HeartIcon />
          </span>
          <span className="text-[17px] font-semibold">{bed ? t.bed.replace("{bed}", bed) : " "}</span>
        </div>
        <div className="flex items-center gap-2">
          {inbox.messages.length > 0 && !inboxOpen && (
            <button
              onClick={() => setInboxOpen(true)}
              aria-label={t.messagesTitle}
              className="relative flex h-11 w-11 items-center justify-center rounded-full bg-white shadow-[0_1px_2px_rgba(43,38,34,0.08)] ring-1 ring-[#EADFD3] active:scale-[0.98]"
            >
              <EnvelopeIcon />
              {inbox.unread.length > 0 && (
                <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#E07A5F] px-1 text-[12px] font-bold text-white">
                  {inbox.unread.length}
                </span>
              )}
            </button>
          )}
          {step !== "language" && (
            <button
              onClick={() => go("language")}
              className="flex h-11 items-center gap-2 rounded-full bg-white px-4 text-[16px] font-medium shadow-[0_1px_2px_rgba(43,38,34,0.08)] ring-1 ring-[#EADFD3] active:scale-[0.98]"
            >
              <GlobeIcon />
              {LANGUAGES.find((l) => l.code === lang)?.name}
            </button>
          )}
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-5 py-4">
        <div className="flex w-full max-w-[580px] flex-col">
          {!missing && !inboxOpen && <InboxBanner count={inbox.unread.length} t={t} onOpen={() => setInboxOpen(true)} />}
          {missing ? (
            <Card>
              <p className="py-10 text-center text-[20px] leading-relaxed">{t.notFound}</p>
            </Card>
          ) : inboxOpen ? (
            <Inbox patientId={patientId} messages={inbox.messages} t={t} onSeen={inbox.markRead} onClose={() => setInboxOpen(false)} />
          ) : step === "language" ? (
            <Card>
              <div className="mb-6 space-y-1">
                <h1 className="text-[30px] font-semibold leading-tight">{COPY.en.chooseLanguage}</h1>
                <p className={`text-[17px] leading-relaxed ${muted}`}>
                  {LANGUAGES.filter((l) => l.code !== "en").map((l) => COPY[l.code].chooseLanguage).join(" · ")}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {LANGUAGES.map((l) => (
                  <button
                    key={l.code}
                    onClick={() => {
                      if (l.code !== lang) redo(); // a transcript in the old language would be wrong
                      setLang(l.code);
                      go("feel");
                    }}
                    className={`flex h-24 items-center justify-center rounded-2xl text-[24px] font-semibold ring-1 transition active:scale-[0.98] ${
                      lang === l.code ? "bg-[#FBE3DC] text-[#9A3A24] ring-[#E9A391]" : "bg-[#FBF7F2] ring-[#EADFD3] hover:bg-[#F6EEE5]"
                    }`}
                  >
                    {l.name}
                  </button>
                ))}
              </div>
            </Card>
          ) : step === "sent" ? (
            <Card>
              <div className="flex flex-col items-center py-8 text-center">
                <span className="mb-6 flex h-24 w-24 items-center justify-center rounded-full bg-[#E3F1E7] text-[#2F7A4A]">
                  <CheckIcon size={48} />
                </span>
                <h1 className="mb-3 text-[28px] font-semibold leading-snug">{t.sentTitle}</h1>
                <p className={`mb-10 text-[19px] leading-relaxed ${muted}`}>{t.sentBody}</p>
                <SecondaryButton onClick={restart}>{t.another}</SecondaryButton>
              </div>
            </Card>
          ) : (
            <>
              <Progress index={stepIndex} />
              <Card>
                {step === "feel" && (
                  <>
                    <Title title={t.feelTitle} hint={typing ? undefined : t.feelHint} />
                    {typing ? (
                      <div className="space-y-3">
                        {rec.state === "blocked" && <p className="text-[16px] text-[#9A3A24]">{t.micBlocked}</p>}
                        <textarea
                          autoFocus
                          value={text}
                          onChange={(e) => setText(e.target.value)}
                          placeholder={t.typePlaceholder}
                          rows={5}
                          className="w-full resize-none rounded-2xl bg-[#FBF7F2] p-4 text-[19px] leading-relaxed outline-none ring-1 ring-[#EADFD3] placeholder:text-[#A99C91] focus:ring-2 focus:ring-[#E07A5F]"
                        />
                      </div>
                    ) : (
                      <div className="flex flex-col items-center py-4">
                        {rec.state !== "done" ? (
                          <>
                            <button
                              onClick={() => (rec.state === "recording" ? rec.stop() : rec.start())}
                              aria-label={rec.state === "recording" ? t.listening : t.tapToSpeak}
                              className="relative flex h-40 w-40 items-center justify-center rounded-full bg-[#E07A5F] text-white shadow-[0_10px_30px_rgba(224,122,95,0.35)] transition active:scale-[0.97]"
                            >
                              {rec.state === "recording" && (
                                <span className="absolute inset-0 animate-ping rounded-full bg-[#E07A5F]/40" aria-hidden />
                              )}
                              {rec.state === "recording" ? <StopIcon /> : <MicIcon />}
                            </button>
                            <p className="mt-5 text-[20px] font-medium" aria-live="polite">
                              {rec.state === "recording" ? `${t.listening} · ${fmt(rec.seconds)}` : t.tapToSpeak}
                            </p>
                          </>
                        ) : (
                          <div className="w-full space-y-4" aria-live="polite">
                            {heard === "checking" && (
                              <p className="flex items-center justify-center gap-3 py-8 text-[20px] font-medium">
                                <span className="h-6 w-6 animate-spin rounded-full border-[3px] border-[#EADFD3] border-t-[#E07A5F]" aria-hidden />
                                {t.checking}
                              </p>
                            )}
                            {heard === "unclear" && (
                              <p className="rounded-2xl bg-[#FBE3DC] p-4 text-[18px] leading-relaxed text-[#9A3A24]">{t.unclear}</p>
                            )}
                            {heard === "ok" && (
                              <div>
                                <label htmlFor="heard" className="mb-2 block text-[21px] font-semibold">
                                  {t.heardTitle}
                                </label>
                                <textarea
                                  id="heard"
                                  value={text}
                                  onChange={(e) => setText(e.target.value)}
                                  rows={4}
                                  className="w-full resize-none rounded-2xl bg-[#FBF7F2] p-4 text-[20px] leading-relaxed outline-none ring-1 ring-[#EADFD3] focus:ring-2 focus:ring-[#E07A5F]"
                                />
                                <p className={`mt-2 text-[16px] ${muted}`}>{t.heardHint}</p>
                              </div>
                            )}
                            <div className="flex flex-wrap items-center justify-center gap-3">
                              {rec.recording && <audio controls src={rec.recording.url} className="w-full max-w-[320px]" />}
                              <button onClick={redo} className="h-12 rounded-full px-4 text-[17px] font-medium text-[#B24A32] underline-offset-4 hover:underline">
                                {t.redo}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                    {voice && rec.state !== "blocked" && (
                      <div className="mt-2 flex justify-center">
                        <button
                          onClick={() => {
                            if (rec.state === "recording") rec.stop();
                            setTyping(!typing);
                          }}
                          className={`h-11 rounded-full px-4 text-[17px] font-medium underline-offset-4 hover:underline ${muted}`}
                        >
                          {typing ? t.speakInstead : t.typeInstead}
                        </button>
                      </div>
                    )}
                    <Nav back={() => go("language")} next={() => go("where")} nextLabel={hasWords ? t.next : t.skip} t={t} />
                  </>
                )}

                {step === "where" && (
                  <>
                    <Title title={t.whereTitle} hint={t.whereHint} />
                    <div className="mx-auto mb-3 flex w-full max-w-[300px] rounded-2xl bg-[#F3EBE2] p-1">
                      {(["front", "back"] as const).map((s) => (
                        <button
                          key={s}
                          onClick={() => setSide(s)}
                          aria-pressed={side === s}
                          className={`h-12 flex-1 rounded-xl text-[18px] font-medium transition ${
                            side === s ? "bg-white shadow-[0_1px_3px_rgba(43,38,34,0.12)]" : muted
                          }`}
                        >
                          {s === "front" ? t.sideFront : t.sideBack}
                        </button>
                      ))}
                    </div>
                    <BodyMap side={side} selected={regions} onToggle={toggle} labels={t.regions} />
                    <div className="mt-4 flex min-h-12 flex-wrap justify-center gap-2" aria-live="polite">
                      {regions.length === 0 ? (
                        <span className={`py-3 text-[17px] ${muted}`}>{t.nothingSelected}</span>
                      ) : (
                        regions.map((id) => (
                          <button
                            key={id}
                            onClick={() => toggle(id)}
                            className="flex h-12 items-center gap-2 rounded-full bg-[#FBE3DC] pl-4 pr-3 text-[17px] font-medium text-[#9A3A24] active:scale-[0.98]"
                          >
                            {t.regions[id]}
                            <XIcon />
                          </button>
                        ))
                      )}
                    </div>
                    <Nav back={() => go("feel")} next={() => go("review")} nextLabel={regions.length ? t.next : t.skip} t={t} />
                  </>
                )}

                {step === "review" && (
                  <>
                    <Title title={t.reviewTitle} />
                    <dl className="mb-6 space-y-4">
                      <div className="rounded-2xl bg-[#FBF7F2] p-4 ring-1 ring-[#EADFD3]">
                        <dt className={`mb-1 text-[15px] font-medium ${muted}`}>{t.yourWords}</dt>
                        <dd className="text-[19px] leading-relaxed">
                          {text.trim() || t.none}
                        </dd>
                      </div>
                      <div className="rounded-2xl bg-[#FBF7F2] p-4 ring-1 ring-[#EADFD3]">
                        <dt className={`mb-2 text-[15px] font-medium ${muted}`}>{t.areas}</dt>
                        <dd className="flex flex-wrap gap-2">
                          {regions.length ? (
                            regions.map((id) => (
                              <span key={id} className="rounded-full bg-[#FBE3DC] px-3 py-1.5 text-[16px] font-medium text-[#9A3A24]">
                                {t.regions[id]}
                              </span>
                            ))
                          ) : (
                            <span className="text-[19px]">{t.none}</span>
                          )}
                        </dd>
                      </div>
                    </dl>
                    {error && (
                      <p role="alert" className="mb-4 rounded-2xl bg-[#FBE3DC] p-4 text-[17px] font-medium text-[#9A3A24]">
                        {error}
                      </p>
                    )}
                    <button
                      onClick={send}
                      disabled={sending}
                      className="h-16 w-full rounded-2xl bg-[#E07A5F] text-[20px] font-semibold text-white shadow-[0_8px_24px_rgba(224,122,95,0.3)] transition hover:bg-[#D56C51] active:scale-[0.99] disabled:opacity-70"
                    >
                      {sending ? t.sending : t.send}
                    </button>
                    <div className="mt-3 flex justify-center">
                      <SecondaryButton onClick={() => go("where")} quiet>
                        {t.back}
                      </SecondaryButton>
                    </div>
                  </>
                )}
              </Card>
            </>
          )}
        </div>
      </main>

      <footer className="px-5 pb-5">
        <div className="mx-auto flex max-w-[580px] items-center gap-3 rounded-2xl bg-[#FCEFD5] px-5 py-4 text-[#7A4B0B]">
          <BellIcon />
          <p className="text-[17px] font-medium leading-snug">{t.safety}</p>
        </div>
      </footer>
    </div>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return <section className="rounded-[28px] bg-white p-6 shadow-[0_1px_2px_rgba(43,38,34,0.06),0_8px_32px_rgba(43,38,34,0.06)] sm:p-8">{children}</section>;
}

function Title({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="mb-6">
      <h1 className="text-[28px] font-semibold leading-tight">{title}</h1>
      {hint && <p className={`mt-2 text-[18px] leading-relaxed ${muted}`}>{hint}</p>}
    </div>
  );
}

function Progress({ index }: { index: number }) {
  return (
    <div className="mb-4 flex justify-center gap-2" aria-hidden>
      {STEPS.map((s, i) => (
        <span key={s} className={`h-2 rounded-full transition-all ${i === index ? "w-8 bg-[#E07A5F]" : i < index ? "w-2 bg-[#E9A391]" : "w-2 bg-[#E6DACD]"}`} />
      ))}
    </div>
  );
}

function Nav({ back, next, nextLabel, t }: { back: () => void; next: () => void; nextLabel: string; t: (typeof COPY)[Lang] }) {
  return (
    <div className="mt-8 flex gap-3">
      <button onClick={back} className="h-14 rounded-2xl bg-[#F3EBE2] px-6 text-[18px] font-medium active:scale-[0.98]">
        {t.back}
      </button>
      <button onClick={next} className="h-14 flex-1 rounded-2xl bg-[#2B2622] text-[18px] font-semibold text-white active:scale-[0.99]">
        {nextLabel}
      </button>
    </div>
  );
}

function SecondaryButton({ children, onClick, quiet }: { children: React.ReactNode; onClick: () => void; quiet?: boolean }) {
  return (
    <button
      onClick={onClick}
      className={`h-14 rounded-2xl px-6 text-[18px] font-medium active:scale-[0.98] ${quiet ? muted : "bg-[#F3EBE2]"}`}
    >
      {children}
    </button>
  );
}

const svg = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const HeartIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" {...svg} aria-hidden>
    <path d="M19.5 12.6 12 20l-7.5-7.4A5 5 0 1 1 12 6a5 5 0 1 1 7.5 6.6Z" />
  </svg>
);
const GlobeIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" {...svg} aria-hidden>
    <circle cx="12" cy="12" r="9" />
    <path d="M3.6 9h16.8M3.6 15h16.8M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
  </svg>
);
const MicIcon = () => (
  <svg width="56" height="56" viewBox="0 0 24 24" {...svg} aria-hidden>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
  </svg>
);
const StopIcon = () => (
  <svg width="48" height="48" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
    <rect x="6" y="6" width="12" height="12" rx="2.5" />
  </svg>
);
const CheckIcon = ({ size = 24 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" {...svg} strokeWidth={2.5} aria-hidden>
    <path d="m5 12 5 5L20 7" />
  </svg>
);
const XIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" {...svg} aria-hidden>
    <path d="M18 6 6 18M6 6l12 12" />
  </svg>
);
const BellIcon = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" {...svg} className="shrink-0" aria-hidden>
    <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.9 1.9 0 0 0 3.4 0" />
  </svg>
);
