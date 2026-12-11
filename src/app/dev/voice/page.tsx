"use client";

// Dev-only voice lab: speak in any language and see what Cohere hears, and type English to see what a patient
// would get back. Same recorder and WAV conversion as the tablet. Open http://localhost:3000/dev/voice in Chrome.
import { useState } from "react";
import { canSpeak } from "@/shared/voice";
import { blobToBase64 } from "@/frontend/components/tablet/report";
import { useRecorder } from "@/frontend/components/tablet/useRecorder";
import { toWav } from "@/frontend/components/tablet/wav";

const LANGS = [
  { code: "en", name: "English", speech: "en-CA" },
  { code: "fr", name: "Français", speech: "fr-CA" },
  { code: "hi", name: "हिन्दी", speech: "hi-IN" },
  { code: "pa", name: "ਪੰਜਾਬੀ", speech: "pa-IN" },
];

type Heard = { heard: string; english: string; unclear: boolean; transcribeMs: number; translateMs: number };

async function call(body: object) {
  const res = await fetch("/api/dev/voice", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error ?? res.statusText);
  return json;
}

export default function VoiceLab() {
  const [lang, setLang] = useState("hi");
  const rec = useRecorder(60);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Heard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [english, setEnglish] = useState("A nurse is coming to check on you. Your blood test results are back.");
  const [outgoing, setOutgoing] = useState<{ text: string; ms: number } | null>(null);
  const speech = LANGS.find((l) => l.code === lang)!.speech;

  async function transcribeIt() {
    if (!rec.recording) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const audioBase64 = await blobToBase64(await toWav(rec.recording.blob));
      setResult(await call({ language: lang, audioBase64 }));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function translateOut() {
    setBusy(true);
    setError(null);
    try {
      const r = await call({ language: "en", to: lang, text: english });
      setOutgoing({ text: r.translated, ms: r.translateMs });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  function readAloud(text: string) {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = speech;
    const voice = speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith(speech.slice(0, 2)));
    if (voice) u.voice = voice;
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  }

  const box = "rounded-2xl border border-[#EDE3D8] bg-white p-6";
  return (
    <main className="min-h-screen bg-[#FBF7F2] px-6 py-10 text-[#2B2622]">
      <div className="mx-auto flex max-w-2xl flex-col gap-6">
        <header>
          <p className="text-sm font-medium uppercase tracking-wide text-[#B24A32]">Dev only</p>
          <h1 className="text-3xl font-semibold">Voice lab</h1>
          <p className="mt-1 text-[#7D7168]">Cohere transcribe-03-2026 and north-small-translate-1.0, with the tablet&apos;s own recorder.</p>
          <p className="mt-1 text-sm text-[#7D7168]">Every attempt is saved to voice-tests/ in the project (not committed) so it can be reviewed and re-run.</p>
        </header>

        <div className="flex gap-2">
          {LANGS.map((l) => (
            <button
              key={l.code}
              onClick={() => {
                setLang(l.code);
                setResult(null);
                setOutgoing(null);
              }}
              className={`h-12 flex-1 rounded-full text-lg font-medium ${lang === l.code ? "bg-[#2B2622] text-white" : "bg-white text-[#2B2622] ring-1 ring-[#EDE3D8]"}`}
            >
              {l.name}
            </button>
          ))}
        </div>
        <p className={`-mt-3 text-sm ${canSpeak(lang) ? "text-[#2F7A4A]" : "text-[#9A3A24]"}`}>
          {canSpeak(lang) ? "Voice is on for this language in the tablet." : "Voice is OFF for this language in the tablet (it failed testing). Try it here anyway."}
        </p>

        <section className={box}>
          <h2 className="text-xl font-semibold">1 · Patient speaks → care team reads</h2>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              onClick={() => (rec.state === "recording" ? rec.stop() : rec.start())}
              className={`h-14 rounded-full px-6 text-lg font-semibold text-white ${rec.state === "recording" ? "bg-[#C8553D]" : "bg-[#E07A5F]"}`}
            >
              {rec.state === "recording" ? `Stop · ${rec.seconds}s` : rec.recording ? "Record again" : "Record"}
            </button>
            {rec.recording && <audio controls src={rec.recording.url} />}
            <button
              disabled={!rec.recording || busy || rec.state === "recording"}
              onClick={transcribeIt}
              className="h-14 rounded-full bg-[#2B2622] px-6 text-lg font-semibold text-white disabled:opacity-40"
            >
              {busy ? "Working…" : "Transcribe"}
            </button>
          </div>
          {rec.state === "blocked" && <p className="mt-3 text-[#9A3A24]">No microphone access. Allow it in the address bar, then reload.</p>}
          {result && (
            <dl className="mt-5 space-y-3">
              <div>
                <dt className="text-sm text-[#7D7168]">Cohere heard ({(result.transcribeMs / 1000).toFixed(1)} s)</dt>
                <dd className="max-h-40 overflow-auto text-lg">{result.heard || "(nothing)"}</dd>
              </div>
              <div>
                <dt className="text-sm text-[#7D7168]">Tablet check</dt>
                <dd className={`text-lg font-medium ${result.unclear ? "text-[#9A3A24]" : "text-[#2F7A4A]"}`}>
                  {result.unclear ? "Unclear: the tablet would ask the patient to record again or type" : "Looks right: the tablet would ask \"Is this what you said?\""}
                </dd>
              </div>
              <div>
                <dt className="text-sm text-[#7D7168]">In English ({(result.translateMs / 1000).toFixed(1)} s)</dt>
                <dd className="text-lg">{result.english || "(nothing)"}</dd>
              </div>
            </dl>
          )}
        </section>

        <section className={box}>
          <h2 className="text-xl font-semibold">2 · Care team writes English → patient reads and hears</h2>
          <textarea value={english} onChange={(e) => setEnglish(e.target.value)} rows={3} className="mt-4 w-full rounded-xl border border-[#EDE3D8] p-3 text-lg" />
          <div className="mt-3 flex gap-3">
            <button disabled={busy || !english.trim()} onClick={translateOut} className="h-12 rounded-full bg-[#2B2622] px-5 font-semibold text-white disabled:opacity-40">
              Translate
            </button>
            {outgoing && (
              <button onClick={() => readAloud(outgoing.text)} className="h-12 rounded-full bg-white px-5 font-semibold ring-1 ring-[#EDE3D8]">
                Read aloud
              </button>
            )}
          </div>
          {outgoing && (
            <p className="mt-4 text-lg">
              {outgoing.text} <span className="text-sm text-[#7D7168]">({(outgoing.ms / 1000).toFixed(1)} s)</span>
            </p>
          )}
        </section>

        {error && <p className="rounded-xl bg-[#FBE3DC] p-4 text-[#9A3A24]">{error}</p>}
      </div>
    </main>
  );
}
