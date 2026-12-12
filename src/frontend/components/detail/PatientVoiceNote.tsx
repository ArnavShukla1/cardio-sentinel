"use client";

import { useId, useState } from "react";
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
export function PatientVoiceNote({
  patientId,
  report: r,
  featured = false,
}: {
  patientId: string;
  report: PatientReport;
  featured?: boolean;
}) {
  const [lang, setLang] = useState("en");
  const [translations, setTranslations] = useState<Record<string, string>>({});
  const [translating, setTranslating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const selectId = useId();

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
      if (!res.ok || typeof data?.text !== "string") throw new Error(data?.error ?? "Translation unavailable");
      setTranslations((t) => ({ ...t, [next]: data.text }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Translation unavailable");
    } finally {
      setTranslating(false);
    }
  }

  const delta = r.riskBefore != null && r.riskAfter != null ? r.riskAfter - r.riskBefore : null;
  const risk =
    r.riskAfter != null ? (
      <span
        className={`inline-flex items-center rounded-full px-3 py-0.5 font-mono text-[13px] font-semibold tabular-nums ${
          delta != null && delta > 0.005
            ? "bg-[#fdf3e0] text-[#7a4600]"
            : delta != null && delta < -0.005
              ? "bg-[#edf6f0] text-[#194d30]"
              : "bg-[#efebe3] text-[#5c4b45]"
        }`}
      >
        Risk {r.riskBefore != null ? `${formatPct(r.riskBefore)} → ` : ""}
        {formatPct(r.riskAfter)}
        {delta != null && delta > 0.005 ? " ↑" : delta != null && delta < -0.005 ? " ↓" : ""}
      </span>
    ) : r.riskBefore != null && !processing ? (
      <span className="text-[13px] text-[#5c4b45]">Re-scoring…</span>
    ) : null;

  return (
    <div
      className={
        featured
          ? "rounded-2xl border border-[#c6dbf2] bg-[#f4f8fd] p-6 sm:p-7"
          : "rounded-xl border border-[#ece6dc] bg-[#faf8f4] px-4 py-3.5"
      }
    >
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2 text-sm text-[#5c4b45]">
        <strong className={featured ? "text-lg font-semibold text-[#163d6b]" : "text-sm font-semibold text-[#241a17]"}>
          {featured ? "Latest message from patient" : "From patient"}
        </strong>
        <span>
          Spoke {name(r.language)} · {formatClock(r.submittedAt)}
        </span>
        {risk}
        <span className="ml-auto flex items-center gap-2">
          {r.hasAudio && (
            <button
              type="button"
              onClick={() => setListening((v) => !v)}
              className="min-h-[40px] rounded-xl border border-[#c6d6ea] bg-[#fffefb] px-3.5 text-sm font-semibold text-[#241a17] transition hover:bg-[#eaf2fc] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#163d6b]"
            >
              {listening ? "Hide audio" : "▶ Listen"}
            </button>
          )}
          <label htmlFor={selectId} className="sr-only">
            Read patient message in language
          </label>
          <select
            id={selectId}
            value={lang}
            onChange={(e) => void pick(e.target.value)}
            disabled={processing}
            className="rounded-xl border border-[#c6d6ea] bg-[#fffefb] px-3 py-2 text-sm font-semibold leading-normal text-[#241a17] focus-visible:border-[#3c241c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3c241c]/20"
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
          className="mt-3.5 h-10 w-full"
        />
      )}

      <p
        lang={lang}
        className={`mt-3 leading-relaxed text-[#241a17] ${featured ? "text-[17px] font-medium" : "text-base"}`}
      >
        {processing ? (
          <span className="text-[#5c4b45]">Transcribing and translating…</span>
        ) : translating ? (
          <span className="text-[#5c4b45]">Translating…</span>
        ) : text ? (
          `“${text}”`
        ) : (
          !r.bodyMap.length && <span className="text-[#5c4b45]">(no words recorded)</span>
        )}
      </p>
      {r.bodyMap.length > 0 && (
        <p className="mt-2.5 text-sm font-semibold text-[#3c241c]">
          Points to: {r.bodyMap.map(bodyRegionLabel).join(", ")}
        </p>
      )}
      {error && <p className="mt-2 text-sm font-medium text-[#7a4600]">{error}</p>}
    </div>
  );
}
