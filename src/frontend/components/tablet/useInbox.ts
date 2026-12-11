"use client";

import { useCallback, useEffect, useState } from "react";
import type { CareTeamMessage } from "@/shared/types";

/** The care team's messages for this patient (D4 API), polled. markRead sends the read receipt. */
export function useInbox(patientId: string, everyMs = 4000) {
  const [messages, setMessages] = useState<CareTeamMessage[]>([]);

  useEffect(() => {
    let live = true;
    const load = () =>
      fetch(`/api/patients/${encodeURIComponent(patientId)}/messages`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { messages: CareTeamMessage[] } | null) => {
          // Keep a local read time: the receipt may still be on its way when the next poll lands
          if (live && d) setMessages((old) => d.messages.map((m) => ({ ...m, readAt: m.readAt ?? old.find((o) => o.id === m.id)?.readAt ?? null })));
        })
        .catch(() => {});
    load();
    const timer = setInterval(load, everyMs);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [patientId, everyMs]);

  const markRead = useCallback(
    (ids: string[]) => {
      if (!ids.length) return;
      const now = new Date().toISOString();
      setMessages((ms) => ms.map((m) => (ids.includes(m.id) && !m.readAt ? { ...m, readAt: now } : m)));
      for (const id of ids)
        void fetch(`/api/patients/${encodeURIComponent(patientId)}/messages/${encodeURIComponent(id)}/read`, { method: "POST" }).catch(() => {});
    },
    [patientId],
  );

  return { messages, unread: messages.filter((m) => !m.readAt), markRead };
}

const SPEECH_LANG: Record<string, string> = { en: "en-CA", fr: "fr-CA", hi: "hi-IN", pa: "pa-IN" };

/** Read aloud with the device's own voices (the handbook has no Cohere text-to-speech). Null when the device has no voice for the language. */
export function useReadAloud() {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  useEffect(() => {
    if (typeof speechSynthesis === "undefined") return;
    const load = () => setVoices(speechSynthesis.getVoices());
    load();
    speechSynthesis.addEventListener("voiceschanged", load);
    return () => speechSynthesis.removeEventListener("voiceschanged", load);
  }, []);
  return useCallback(
    (language: string) => {
      const voice = voices.find((v) => v.lang.toLowerCase().replace("_", "-").startsWith(language));
      if (!voice) return null;
      return (text: string) => {
        const u = new SpeechSynthesisUtterance(text);
        u.lang = SPEECH_LANG[language] ?? language;
        u.voice = voice;
        u.rate = 0.9; // a little slower for patients
        speechSynthesis.cancel();
        speechSynthesis.speak(u);
      };
    },
    [voices],
  );
}
