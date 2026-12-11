"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type RecorderState = "idle" | "recording" | "done" | "blocked";
export interface Recording {
  blob: Blob;
  url: string;
  mimeType: string;
  seconds: number;
}

const MIME_TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];

/** Microphone recording with MediaRecorder. Stops by itself at maxSeconds. "blocked" = no mic or permission denied. */
export function useRecorder(maxSeconds = 60, onDone?: (recording: Recording) => void) {
  const [state, setState] = useState<RecorderState>("idle");
  const [seconds, setSeconds] = useState(0);
  const [recording, setRecording] = useState<Recording | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const elapsed = useRef(0);
  const onDoneRef = useRef(onDone);
  useEffect(() => {
    onDoneRef.current = onDone;
  });

  const clearTimer = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  };

  const stop = useCallback(() => {
    clearTimer();
    if (recorder.current?.state === "recording") recorder.current.stop();
  }, []);

  const start = useCallback(async () => {
    if (typeof window === "undefined" || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setState("blocked");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MIME_TYPES.find((m) => MediaRecorder.isTypeSupported(m));
      const rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const type = rec.mimeType || mimeType || "audio/webm";
        const blob = new Blob(chunks, { type });
        const done = { blob, url: URL.createObjectURL(blob), mimeType: type, seconds: elapsed.current };
        setRecording((old) => {
          if (old) URL.revokeObjectURL(old.url);
          return done;
        });
        setState("done");
        onDoneRef.current?.(done);
      };
      recorder.current = rec;
      elapsed.current = 0;
      setSeconds(0);
      rec.start(250);
      setState("recording");
      timer.current = setInterval(() => {
        elapsed.current += 1;
        setSeconds(elapsed.current);
        if (elapsed.current >= maxSeconds) stop();
      }, 1000);
    } catch {
      setState("blocked");
    }
  }, [maxSeconds, stop]);

  const reset = useCallback(() => {
    stop();
    setRecording((old) => {
      if (old) URL.revokeObjectURL(old.url);
      return null;
    });
    setSeconds(0);
    setState("idle");
  }, [stop]);

  useEffect(
    () => () => {
      clearTimer();
      if (recorder.current?.state === "recording") recorder.current.stop();
    },
    [],
  );

  return { state, seconds, recording, start, stop, reset };
}
