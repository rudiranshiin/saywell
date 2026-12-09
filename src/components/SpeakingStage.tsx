import { useEffect, useRef, useState } from "react";
import {
  AlertIcon,
  KeyboardIcon,
  MicIcon,
  ShieldIcon,
} from "./Icons";
import {
  MAX_AUDIO_UPLOAD_BYTES,
  MAX_RECORDING_SECONDS,
  useVoiceRecorder,
} from "../hooks/useVoiceRecorder";
import { transcribeAudio } from "../lib/api";

const MAX_TRANSCRIPT_CHARS = 1500;
const METER_BARS = 14;

export interface ConfirmedTurn {
  transcript: string;
  usedTypingFallback: boolean;
  editedByUser: boolean;
  originalTranscript: string;
  durationMs: number | null;
}

interface SpeakingStageProps {
  situationId: string;
  partnerLabel: string;
  openingLine: string;
  turnHint?: string;
  confirmLabel?: string;
  submitting?: boolean;
  submitError?: string | null;
  consented: boolean;
  onRequestConsent: () => void;
  onStepChange: (step: 1 | 2 | 3) => void;
  onTurnConfirmed: (turn: ConfirmedTurn) => void;
}

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function SpeakingStage({
  situationId,
  partnerLabel,
  openingLine,
  turnHint,
  confirmLabel = "Confirm transcript for coaching",
  submitting = false,
  submitError = null,
  consented,
  onRequestConsent,
  onStepChange,
  onTurnConfirmed,
}: SpeakingStageProps) {
  const recorder = useVoiceRecorder();
  const [typingMode, setTypingMode] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [originalTranscript, setOriginalTranscript] = useState("");
  const [transcribing, setTranscribing] = useState(false);
  const [transcribeError, setTranscribeError] = useState<string | null>(null);
  const [emptyTranscriptNotice, setEmptyTranscriptNotice] = useState(false);
  const [confirmedTurn, setConfirmedTurn] = useState<ConfirmedTurn | null>(null);

  const lastTranscribedUrlRef = useRef<string | null>(null);
  const previousSituationRef = useRef<string>(situationId);

  // Reset stage cleanly whenever the user switches to another situation
  useEffect(() => {
    if (previousSituationRef.current !== situationId) {
      previousSituationRef.current = situationId;
      recorder.resetTake();
      setTypingMode(false);
      setTranscript("");
      setOriginalTranscript("");
      setTranscribing(false);
      setTranscribeError(null);
      setEmptyTranscriptNotice(false);
      setConfirmedTurn(null);
      lastTranscribedUrlRef.current = null;
    }
  }, [situationId, recorder]);

  // Update parent step indicator cleanly
  useEffect(() => {
    if (recorder.take || confirmedTurn) {
      onStepChange(3);
    } else if (recorder.status === "recording" || typingMode) {
      onStepChange(2);
    } else {
      onStepChange(1);
    }
  }, [recorder.take, recorder.status, typingMode, confirmedTurn, onStepChange]);

  // Automatically open clearly labelled typing fallback when mic is denied/unavailable
  useEffect(() => {
    if (recorder.status === "mic-denied" || recorder.status === "mic-unavailable") {
      setTypingMode(true);
    }
  }, [recorder.status]);

  async function runTranscription(blob: Blob) {
    if (!consented) {
      return;
    }
    if (blob.size > MAX_AUDIO_UPLOAD_BYTES) {
      return;
    }
    setTranscribing(true);
    setTranscribeError(null);
    setEmptyTranscriptNotice(false);

    const result = await transcribeAudio(blob);
    setTranscribing(false);

    if (!result.ok) {
      setTranscribeError(result.error);
      return;
    }

    if (result.data.isEmpty) {
      setEmptyTranscriptNotice(true);
      setOriginalTranscript("");
      return;
    }

    setOriginalTranscript(result.data.transcript);
    setTranscript(result.data.transcript);
  }

  // Trigger transcription automatically once a new non-oversize take finishes (when consented)
  useEffect(() => {
    const currentTake = recorder.take;
    if (!currentTake) {
      return;
    }
    if (lastTranscribedUrlRef.current === currentTake.objectUrl) {
      return;
    }
    lastTranscribedUrlRef.current = currentTake.objectUrl;
    if (consented && currentTake.blob.size <= MAX_AUDIO_UPLOAD_BYTES) {
      void runTranscription(currentTake.blob);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recorder.take, consented]);

  function handleConfirmTurn() {
    const trimmed = transcript.trim();
    if (!trimmed) {
      return;
    }
    const turn: ConfirmedTurn = {
      transcript: trimmed,
      usedTypingFallback: typingMode && !recorder.take,
      editedByUser: Boolean(originalTranscript && trimmed !== originalTranscript.trim()),
      originalTranscript,
      durationMs: recorder.take ? recorder.take.durationMs : null,
    };
    setConfirmedTurn(turn);
    onTurnConfirmed(turn);
  }

  function handleRecordAgain() {
    recorder.resetTake();
    setTranscript("");
    setOriginalTranscript("");
    setTranscribeError(null);
    setEmptyTranscriptNotice(false);
    setConfirmedTurn(null);
    setTypingMode(false);
    lastTranscribedUrlRef.current = null;
  }

  const isRecording = recorder.status === "recording";
  const hasTake = Boolean(recorder.take);
  const isMicBlocked = recorder.status === "mic-denied" || recorder.status === "mic-unavailable";
  const litBars = isRecording ? Math.max(1, Math.round(recorder.inputLevel * METER_BARS)) : 0;

  return (
    <div>
      <div className="prompt-quote">
        <p className="prompt-quote__label">{partnerLabel}</p>
        <p className="prompt-quote__text">“{openingLine}”</p>
      </div>

      {turnHint && (
        <div className="transfer-banner" role="note">
          <p>{turnHint}</p>
        </div>
      )}

      {!hasTake && !typingMode && (
        <p className="lead-copy" style={{ marginBottom: "1.1rem" }}>
          Respond aloud first in your own words—before seeing any model phrasing. Aim for one or two natural sentences.
        </p>
      )}

      {recorder.errorMessage && (
        <div className="alert-box" role="alert">
          <p className="alert-box__head">
            <AlertIcon />
            {recorder.status === "mic-denied"
              ? "Microphone access is blocked"
              : recorder.status === "mic-unavailable"
                ? "Microphone unavailable"
                : recorder.status === "interrupted"
                  ? "Recording interrupted"
                  : "Recording notice"}
          </p>
          <p>{recorder.errorMessage}</p>
        </div>
      )}

      {/* STEP 1-2: VOICE RECORDING PANEL */}
      {!hasTake && (
        <section className="stage-panel" aria-label="Voice recording controls">
          <div className="stage-panel__head">
            <span className="status-chip">
              <span
                className={`status-dot ${isRecording ? "is-live" : isMicBlocked ? "is-warn" : ""}`}
                aria-hidden="true"
              />
              {isRecording
                ? "Recording aloud…"
                : recorder.status === "requesting-permission"
                  ? "Requesting microphone permission…"
                  : recorder.status === "mic-denied"
                    ? "Microphone blocked"
                    : recorder.status === "mic-unavailable"
                      ? "Microphone unavailable"
                      : "Microphone ready"}
            </span>
            <span className="timer-readout" aria-live="off">
              {formatTimer(recorder.elapsedSeconds)} / {formatTimer(MAX_RECORDING_SECONDS)} max
            </span>
          </div>

          <div
            className="level-meter"
            role="meter"
            aria-label="Microphone input level"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(recorder.inputLevel * 100)}
          >
            {Array.from({ length: METER_BARS }).map((_, idx) => (
              <span
                key={idx}
                className={`level-bar ${idx < litBars ? "is-lit" : ""}`}
              />
            ))}
          </div>

          <div className="btn-row" style={{ marginTop: "1rem" }}>
            {!isRecording ? (
              <>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={recorder.status === "requesting-permission"}
                  onClick={() => {
                    setTypingMode(false);
                    void recorder.startRecording();
                  }}
                >
                  <MicIcon />
                  {isMicBlocked ? "Retry microphone" : "Start recording"}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  aria-pressed={typingMode}
                  onClick={() => setTypingMode((prev) => !prev)}
                >
                  <KeyboardIcon />
                  {typingMode ? "Hide typing fallback" : "Type instead"}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={recorder.stopRecording}
                >
                  Stop recording
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={recorder.cancelRecording}
                >
                  Cancel
                </button>
              </>
            )}
          </div>
        </section>
      )}

      {/* STEP 3: LOCAL PLAYBACK + TRANSCRIPT REVIEW */}
      {hasTake && recorder.take && (
        <section className="stage-panel" aria-labelledby="take-review-heading">
          <div className="stage-panel__head">
            <h2 id="take-review-heading" className="field-label" style={{ margin: 0 }}>
              Your recording (local in-memory only)
            </h2>
            <span className="timer-readout">
              {formatTimer(Math.round(recorder.take.durationMs / 1000))}
            </span>
          </div>

          <audio
            controls
            src={recorder.take.objectUrl}
            className="audio-player"
            aria-label="Replay your recording"
          />

          {recorder.take.likelySilent && (
            <div className="alert-box" role="status" style={{ marginTop: "0.9rem" }}>
              <p className="alert-box__head">
                <AlertIcon />
                Recording sounded very quiet or brief
              </p>
              <p>
                Replay your clip above to check your microphone input, or record again / type your response below.
              </p>
            </div>
          )}

          {!consented && (
            <div className="alert-box" role="status" style={{ marginTop: "0.9rem" }}>
              <p className="alert-box__head">
                <ShieldIcon />
                External transcription paused (local-only mode)
              </p>
              <p>
                Your recording stayed on your device. Enable external provider consent to transcribe automatically with OpenAI, or type what you said below.
              </p>
              <div className="btn-row" style={{ marginTop: "0.75rem" }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={onRequestConsent}
                >
                  Review &amp; enable external providers
                </button>
              </div>
            </div>
          )}

          {transcribing && (
            <p className="lead-copy" role="status" aria-live="polite" style={{ marginTop: "0.9rem" }}>
              Transcribing your recording…
            </p>
          )}

          {transcribeError && (
            <div className="alert-box" role="alert" style={{ marginTop: "0.9rem" }}>
              <p className="alert-box__head">
                <AlertIcon />
                Transcription failed
              </p>
              <p>{transcribeError}</p>
              <div className="btn-row" style={{ marginTop: "0.75rem" }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => void runTranscription(recorder.take!.blob)}
                >
                  Retry transcription
                </button>
              </div>
            </div>
          )}

          {emptyTranscriptNotice && (
            <div className="alert-box" role="status" style={{ marginTop: "0.9rem" }}>
              <p className="alert-box__head">
                <AlertIcon />
                No speech detected in recording
              </p>
              <p>
                We didn’t catch any spoken words in that clip—Saywell never invents a transcript. Record again or type what you wanted to say below.
              </p>
            </div>
          )}
        </section>
      )}

      {/* EDITABLE TRANSCRIPT OR CLEARLY LABELLED TYPING FALLBACK */}
      {(typingMode || hasTake) && (
        <section className="stage-panel" aria-labelledby="transcript-editor-heading">
          <div className="stage-panel__head">
            <h2 id="transcript-editor-heading" className="field-label" style={{ margin: 0 }}>
              {hasTake ? "Review or correct your transcript" : "Type what you would say aloud"}
            </h2>
            {!hasTake && (
              <span className="status-badge">
                Typing fallback · {isMicBlocked ? "Speech unavailable" : "Manual input"}
              </span>
            )}
          </div>

          <p className="scene-brief" style={{ marginBottom: "0.75rem" }}>
            {hasTake
              ? "Transcription can mishear words or names—edit anything below so coaching reflects what you actually meant."
              : "Write it the way you would actually speak out loud, not as a formal email."}
          </p>

          <div className="field-group">
            <label htmlFor="turn-transcript-input" className="transcript-label">
              <span>{hasTake ? "Your transcript" : "Your spoken response (typed)"}</span>
              <span>
                {transcript.length} / {MAX_TRANSCRIPT_CHARS}
              </span>
            </label>
            <textarea
              id="turn-transcript-input"
              className="transcript-input"
              rows={4}
              maxLength={MAX_TRANSCRIPT_CHARS}
              placeholder="Write or correct your spoken response…"
              value={transcript}
              onChange={(event) => {
                setTranscript(event.target.value);
                setConfirmedTurn(null);
              }}
              disabled={transcribing}
            />
          </div>

          {submitError && (
            <div className="alert-box" role="alert">
              <p className="alert-box__head">
                <AlertIcon />
                Coaching request failed
              </p>
              <p>{submitError}</p>
            </div>
          )}

          {confirmedTurn && !submitError && !submitting && (
            <div className="alert-box alert-box--success" role="status">
              <p className="alert-box__head">Transcript confirmed for coaching</p>
              <p>
                {confirmedTurn.usedTypingFallback
                  ? "Using your typed response."
                  : confirmedTurn.editedByUser
                    ? "Using your edited transcript (preserving your corrections)."
                    : "Using your reviewed transcript."}
              </p>
            </div>
          )}

          <div className="btn-row">
            <button
              type="button"
              className="btn btn-primary"
              disabled={transcribing || submitting || transcript.trim().length === 0}
              onClick={handleConfirmTurn}
            >
              {submitting ? "Getting coaching…" : confirmLabel}
            </button>

            {hasTake && (
              <button
                type="button"
                className="btn btn-secondary"
                disabled={transcribing || submitting}
                onClick={handleRecordAgain}
              >
                Record again (discard take)
              </button>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
