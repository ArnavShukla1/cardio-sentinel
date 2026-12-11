"use client";

// D5: "Messages from your care team" on the tablet. Each message is already in the patient's language (D4
// translates it). The patient can hear it read aloud on the device, or play the clinician's own recording.
import { useEffect } from "react";
import type { CareTeamMessage } from "@/shared/types";
import type { COPY, Lang } from "./i18n";
import { useReadAloud } from "./useInbox";

const LOCALE: Record<string, string> = { en: "en-CA", fr: "fr-CA", hi: "hi-IN", pa: "pa-IN" };

export function InboxBanner({ count, t, onOpen }: { count: number; t: (typeof COPY)[Lang]; onOpen: () => void }) {
  if (!count) return null;
  return (
    <button
      onClick={onOpen}
      className="mb-4 flex w-full items-center gap-4 rounded-[24px] bg-[#2B2622] px-5 py-4 text-left text-white shadow-[0_8px_24px_rgba(43,38,34,0.18)] active:scale-[0.99]"
      aria-live="polite"
    >
      <span className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#E07A5F]">
        <EnvelopeIcon />
        <span className="absolute -right-1 -top-1 flex h-6 min-w-6 items-center justify-center rounded-full bg-white px-1.5 text-[14px] font-bold text-[#B24A32]">{count}</span>
      </span>
      <span className="flex-1 text-[19px] font-medium leading-snug">{t.newMessage}</span>
      <span className="rounded-full bg-white/15 px-4 py-2 text-[17px] font-semibold">{t.openMessages}</span>
    </button>
  );
}

export function Inbox({
  patientId,
  messages,
  t,
  onSeen,
  onClose,
}: {
  patientId: string;
  messages: CareTeamMessage[];
  t: (typeof COPY)[Lang];
  onSeen: (ids: string[]) => void;
  onClose: () => void;
}) {
  const readAloudIn = useReadAloud();
  // Opening the inbox shows every message, so they count as read
  const unseen = messages.filter((m) => !m.readAt).map((m) => m.id).join(",");
  useEffect(() => {
    if (unseen) onSeen(unseen.split(","));
  }, [unseen, onSeen]);
  useEffect(() => () => void (typeof speechSynthesis !== "undefined" && speechSynthesis.cancel()), []);

  return (
    <div className="rounded-[28px] bg-white p-6 shadow-[0_1px_2px_rgba(43,38,34,0.06),0_12px_40px_rgba(43,38,34,0.08)] sm:p-8">
      <div className="mb-6 flex items-start justify-between gap-4">
        <h1 className="text-[28px] font-semibold leading-tight">{t.messagesTitle}</h1>
        <button onClick={onClose} className="h-12 shrink-0 rounded-full bg-[#F3ECE4] px-5 text-[17px] font-semibold active:scale-[0.98]">
          {t.close}
        </button>
      </div>
      <ul className="space-y-4">
        {[...messages].reverse().map((m) => {
          const speak = readAloudIn(m.language);
          return (
            <li key={m.id} lang={m.language} className="rounded-2xl bg-[#FBF7F2] p-5 ring-1 ring-[#EADFD3]">
              <p className="mb-2 text-[15px] font-medium text-[#7D7168]">
                {m.from} · {new Date(m.sentAt).toLocaleTimeString(LOCALE[m.language] ?? undefined, { hour: "numeric", minute: "2-digit" })}
              </p>
              <p className="text-[22px] leading-relaxed">{m.translatedText}</p>
              {(speak || m.hasAudio) && (
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  {speak && (
                    <button
                      onClick={() => speak(m.translatedText)}
                      className="flex h-12 items-center gap-2 rounded-full bg-[#E07A5F] px-5 text-[17px] font-semibold text-white active:scale-[0.98]"
                    >
                      <SpeakerIcon />
                      {t.readAloud}
                    </button>
                  )}
                  {m.hasAudio && (
                    <div className="flex flex-col gap-1">
                      <span className="text-[15px] font-medium text-[#7D7168]">{t.playRecording}</span>
                      <audio controls preload="none" src={`/api/patients/${encodeURIComponent(patientId)}/messages/${encodeURIComponent(m.id)}/audio`} className="h-11 max-w-[320px]" />
                    </div>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const svg = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;
export const EnvelopeIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" {...svg} aria-hidden>
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <path d="m3 7 9 6 9-6" />
  </svg>
);
const SpeakerIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" {...svg} aria-hidden>
    <path d="M11 5 6 9H3v6h3l5 4z" />
    <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
  </svg>
);
