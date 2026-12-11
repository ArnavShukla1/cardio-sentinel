"use client";

import { useState } from "react";
import type { PatientReport, TranslateRequest } from "@/shared/types";
import { VOICE_LANGUAGES } from "@/shared/voice";
import { bodyRegionLabel } from "@/shared/bodyMap";
import { formatClock, formatPct } from "@/frontend/lib/api";

const NAMES: Record<string, string> = { en: "English", fr: "French", hi: "Hindi", pa: "Punjabi" };
const name = (code: string) => NAMES[code] ?? code;

/**
 * A patient's tablet message on the clinician's page: listen to their own recording, or read it in the language
 * the clinician picks (English by default; their original words; or translated by Cohere on demand), plus how the
 * report moved the MI risk.
 */
export function PatientVoiceNote({ patientId, report: r, featured = false }: { patientId: string; report: PatientReport; featured?: boolean }) {
  const [lang, setLang] = useState("en");
  const [translations, setTranslations] = useState<Record<string, string>>({});
  const [translating, setTranslating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);

  const processing = !r.englishText && Boolean(r.originalText || r.hasAudio);
  const text = lang === "en" ? r.englishText : lang === r.language ? r.originalText : translations[lang];

  async function pick(next: string) {
    setLang(next);
    setError(null);
    if (next === "en" || next === r.language || translations[next] || !r.englishText) return;
    setTranslating(true);
    try {
      const res = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: r.englishText, to: next } satisfies TranslateRequest),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || typeof data?.text !== "string") throw new Error(data?.error ?? "translation unavailable");
      setTranslations((t) => ({ ...t, [next]: data.text }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "translation unavailable");
    } finally {
      setTranslating(false);
    }
  }

  const delta = r.riskBefore != null && r.riskAfter != null ? r.riskAfter - r.riskBefore : null;
  const risk =
    r.riskAfter != null ? (
      <span
        className={`font-mono font-semibold ${delta != null && delta > 0.005 ? "text-[#a22417]" : delta != null && delta < -0.005 ? "text-blue-700" : "text-stone-600"}`}
      >
        Risk {r.riskBefore != null ? `${formatPct(r.riskBefore)} → ` : ""}
        {formatPct(r.riskAfter)}
        {delta != null && delta > 0.005 ? " ↑" : delta != null && delta < -0.005 ? " ↓" : ""}
      </span>
    ) : r.riskBefore != null && !processing ? (
      <span className="text-stone-500">Re-scoring…</span>
    ) : null;

  return (
    <div className={featured ? "rounded-xl border border-[#c9d8ec] bg-[#f6f9fd] p-3.5" : "rounded-lg bg-stone-50 px-3 py-2"}>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-stone-500">
        <b className={featured ? "text-sm text-stone-900" : "text-stone-700"}>{featured ? "Patient's latest message" : "Patient"}</b>
        <span>
          · spoke {name(r.language)} · {formatClock(r.submittedAt)}
        </span>
        {risk && <span>· {risk}</span>}
        <span className="ml-auto flex items-center gap-1.5">
          {r.hasAudio && (
            <button
              type="button"
              onClick={() => setListening((v) => !v)}
              className="h-7 rounded-md border border-stone-300 bg-white px-2 font-semibold text-stone-800 hover:bg-stone-50"
            >
              {listening ? "Hide audio" : "▶ Listen"}
            </button>
          )}
          <select
            aria-label="Read in"
            value={lang}
            onChange={(e) => void pick(e.target.value)}
            disabled={processing}
            className="h-7 rounded-md border border-stone-300 bg-white px-1.5 font-medium text-stone-800"
          >
            {VOICE_LANGUAGES.map((l) => (
              <option key={l} value={l}>
                {name(l)}
                {l === r.language && l !== "en" ? " (original)" : ""}
              </option>
            ))}
          </select>
        </span>
      </div>

      {listening && r.hasAudio && (
        <audio
          controls
          autoPlay
          src={`/api/patients/${encodeURIComponent(patientId)}/reports/${encodeURIComponent(r.id)}/audio`}
          className="mt-2 h-9 w-full"
        />
      )}

      <p lang={lang} className={`mt-1.5 text-stone-900 ${featured ? "text-[15px] leading-snug" : "text-sm"}`}>
        {processing ? (
          <span className="text-stone-500">Transcribing and translating…</span>
        ) : translating ? (
          <span className="text-stone-500">Translating…</span>
        ) : text ? (
          `“${text}”`
        ) : (
          !r.bodyMap.length && <span className="text-stone-500">(no words)</span>
        )}
      </p>
      {r.bodyMap.length > 0 && (
        <p className="mt-1 text-xs font-semibold text-[#a22417]">Points to: {r.bodyMap.map(bodyRegionLabel).join(", ")}</p>
      )}
      {error && <p className="mt-1 text-xs text-red-700">{error}</p>}
    </div>
  );
}
