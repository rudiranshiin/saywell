import { useCallback, useEffect, useRef, useState } from "react";

export const MAX_RECORDING_SECONDS = 90;
export const MAX_AUDIO_UPLOAD_BYTES = Math.floor(3.5 * 1024 * 1024);
const MIN_SPEECH_DURATION_MS = 500;
const SILENCE_PEAK_THRESHOLD = 0.015;

export type RecorderStatus =
  | "idle"
  | "requesting-permission"
  | "recording"
  | "recorded"
  | "interrupted"
  | "mic-denied"
  | "mic-unavailable";

export interface RecordedTake {
  blob: Blob;
  objectUrl: string;
  mimeType: string;
  durationMs: number;
  likelySilent: boolean;
  wasInterrupted: boolean;
  hitDurationCap: boolean;
}

export interface VoiceRecorderState {
  status: RecorderStatus;
  elapsedSeconds: number;
  inputLevel: number;
  take: RecordedTake | null;
  errorMessage: string | null;
  startRecording: () => Promise<void>;
  stopRecording: () => void;
  cancelRecording: () => void;
  resetTake: () => void;
}

const MIME_PREFERENCES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4",
  "audio/ogg;codecs=opus",
];

export function selectSupportedMimeType(): string {
  if (typeof MediaRecorder === "undefined") {
    return "";
  }
  if (typeof MediaRecorder.isTypeSupported !== "function") {
    return "";
  }
  for (const candidate of MIME_PREFERENCES) {
    if (MediaRecorder.isTypeSupported(candidate)) {
      return candidate;
    }
  }
  return "";
}

export function useVoiceRecorder(): VoiceRecorderState {
  const [status, setStatus] = useState<RecorderStatus>("idle");
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [inputLevel, setInputLevel] = useState(0);
  const [take, setTake] = useState<RecordedTake | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startedAtRef = useRef<number>(0);
  const timerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const peakLevelRef = useRef<number>(0);
  const analyserActiveRef = useRef<boolean>(false);
  const cancelRequestedRef = useRef<boolean>(false);
  const interruptedRef = useRef<boolean>(false);
  const hitCapRef = useRef<boolean>(false);
  const objectUrlRef = useRef<string | null>(null);

  const revokeCurrentUrl = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, []);

  const cleanupHardware = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.onended = null;
        track.stop();
      }
      streamRef.current = null;
    }
    recorderRef.current = null;
    setInputLevel(0);
  }, []);

  useEffect(() => {
    return () => {
      cleanupHardware();
      revokeCurrentUrl();
    };
  }, [cleanupHardware, revokeCurrentUrl]);

  const stopRecording = useCallback(() => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      try {
        recorder.stop();
      } catch {
        cleanupHardware();
      }
    }
  }, [cleanupHardware]);

  const cancelRecording = useCallback(() => {
    cancelRequestedRef.current = true;
    chunksRef.current = [];
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      try {
        recorder.stop();
      } catch {
        // Ignore stop race during cancel; hardware cleanup still runs below.
      }
    }
    cleanupHardware();
    setElapsedSeconds(0);
    setErrorMessage(null);
    setStatus("idle");
  }, [cleanupHardware]);

  const resetTake = useCallback(() => {
    cleanupHardware();
    revokeCurrentUrl();
    chunksRef.current = [];
    setTake(null);
    setElapsedSeconds(0);
    setErrorMessage(null);
    setStatus("idle");
  }, [cleanupHardware, revokeCurrentUrl]);

  const startRecording = useCallback(async () => {
    setErrorMessage(null);

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== "function" ||
      typeof MediaRecorder === "undefined"
    ) {
      setStatus("mic-unavailable");
      setErrorMessage(
        "Voice recording is not supported in this browser context. You can complete the full session using Type instead."
      );
      return;
    }

    cleanupHardware();
    revokeCurrentUrl();
    setTake(null);
    chunksRef.current = [];
    peakLevelRef.current = 0;
    analyserActiveRef.current = false;
    cancelRequestedRef.current = false;
    interruptedRef.current = false;
    hitCapRef.current = false;
    setElapsedSeconds(0);
    setStatus("requesting-permission");

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (error) {
      const name = error instanceof Error ? error.name : "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError") {
        setStatus("mic-denied");
        setErrorMessage(
          "Microphone access is blocked. You can still complete the full session using Type instead, or allow Microphone in Chrome’s site settings and retry."
        );
      } else {
        setStatus("mic-unavailable");
        setErrorMessage(
          "No working microphone was detected. Connect a microphone and retry, or complete this session using Type instead."
        );
      }
      return;
    }

    streamRef.current = stream;

    // Optional live audio-level analyser (degrades cleanly when unavailable, e.g. headless/tests)
    try {
      const AudioCtx = window.AudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        audioCtxRef.current = ctx;
        analyserActiveRef.current = true;
        const data = new Uint8Array(analyser.fftSize);
        const pollLevel = () => {
          if (!audioCtxRef.current) {
            return;
          }
          analyser.getByteTimeDomainData(data);
          let sumSquares = 0;
          for (let i = 0; i < data.length; i += 1) {
            const centered = (data[i] - 128) / 128;
            sumSquares += centered * centered;
          }
          const rms = Math.sqrt(sumSquares / data.length);
          const normalized = Math.min(1, rms * 4);
          if (rms > peakLevelRef.current) {
            peakLevelRef.current = rms;
          }
          setInputLevel(normalized);
          rafRef.current = window.requestAnimationFrame(pollLevel);
        };
        rafRef.current = window.requestAnimationFrame(pollLevel);
      }
    } catch {
      analyserActiveRef.current = false;
    }

    const chosenMime = selectSupportedMimeType();
    let recorder: MediaRecorder;
    try {
      recorder = chosenMime
        ? new MediaRecorder(stream, { mimeType: chosenMime })
        : new MediaRecorder(stream);
    } catch {
      cleanupHardware();
      setStatus("mic-unavailable");
      setErrorMessage(
        "Could not start audio recording in this browser. Use Type instead to continue."
      );
      return;
    }

    recorderRef.current = recorder;
    startedAtRef.current = Date.now();

    recorder.ondataavailable = (event: BlobEvent) => {
      if (event.data && event.data.size > 0) {
        chunksRef.current.push(event.data);
      }
    };

    const handleInterruption = (reason: string) => {
      interruptedRef.current = true;
      setErrorMessage(reason);
      if (recorder.state !== "inactive") {
        try {
          recorder.stop();
        } catch {
          cleanupHardware();
          setStatus("interrupted");
        }
      } else {
        cleanupHardware();
        setStatus("interrupted");
      }
    };

    for (const track of stream.getTracks()) {
      track.onended = () => {
        if (!cancelRequestedRef.current && recorderRef.current === recorder) {
          handleInterruption(
            "Recording was interrupted because the microphone stopped unexpectedly. Any audio captured before the interruption is preserved below."
          );
        }
      };
    }

    recorder.onerror = () => {
      handleInterruption(
        "Recording stopped unexpectedly due to an audio error. Any partial audio is preserved below, or you can record again or type instead."
      );
    };

    recorder.onstop = () => {
      const durationMs = Math.max(0, Date.now() - startedAtRef.current);
      const wasCancelled = cancelRequestedRef.current;
      const wasInterrupted = interruptedRef.current;
      const hitDurationCap = hitCapRef.current;
      const recordedChunks = [...chunksRef.current];
      const finalMime = recorder.mimeType || chosenMime || "audio/webm";

      cleanupHardware();

      if (wasCancelled) {
        return;
      }

      const blob = new Blob(recordedChunks, { type: finalMime });
      if (blob.size === 0) {
        setStatus(wasInterrupted ? "interrupted" : "idle");
        setErrorMessage(
          wasInterrupted
            ? "Recording was interrupted before any audio was captured. Try recording again or use Type instead."
            : "No audio was captured. Try recording again or use Type instead."
        );
        return;
      }

      if (blob.size > MAX_AUDIO_UPLOAD_BYTES) {
        const objectUrl = URL.createObjectURL(blob);
        objectUrlRef.current = objectUrl;
        setTake({
          blob,
          objectUrl,
          mimeType: finalMime,
          durationMs,
          likelySilent: false,
          wasInterrupted,
          hitDurationCap,
        });
        setStatus("recorded");
        setErrorMessage(
          "This recording is larger than the 3.5 MB upload limit. You can replay it below, record a shorter turn, or type your response."
        );
        return;
      }

      const likelySilent =
        durationMs < MIN_SPEECH_DURATION_MS ||
        (analyserActiveRef.current && peakLevelRef.current < SILENCE_PEAK_THRESHOLD);

      const objectUrl = URL.createObjectURL(blob);
      objectUrlRef.current = objectUrl;
      setTake({
        blob,
        objectUrl,
        mimeType: finalMime,
        durationMs,
        likelySilent,
        wasInterrupted,
        hitDurationCap,
      });

      if (hitDurationCap) {
        setErrorMessage(
          "Reached the 90-second single-turn limit and stopped recording automatically. Review your clip below."
        );
      }

      setStatus(wasInterrupted ? "interrupted" : "recorded");
    };

    try {
      recorder.start(250);
    } catch {
      cleanupHardware();
      setStatus("mic-unavailable");
      setErrorMessage(
        "Could not start audio capture. You can continue using Type instead."
      );
      return;
    }

    setStatus("recording");
    timerRef.current = window.setInterval(() => {
      const seconds = Math.floor((Date.now() - startedAtRef.current) / 1000);
      setElapsedSeconds(Math.min(MAX_RECORDING_SECONDS, seconds));
      if (seconds >= MAX_RECORDING_SECONDS) {
        hitCapRef.current = true;
        stopRecording();
      }
    }, 250);
  }, [cleanupHardware, revokeCurrentUrl, stopRecording]);

  return {
    status,
    elapsedSeconds,
    inputLevel,
    take,
    errorMessage,
    startRecording,
    stopRecording,
    cancelRecording,
    resetTake,
  };
}
