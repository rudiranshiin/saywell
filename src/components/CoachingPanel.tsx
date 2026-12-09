import { useEffect, useRef, useState } from "react";
import {
  AlertIcon,
  ArrowRightIcon,
  BookmarkIcon,
  CheckIcon,
  RefreshIcon,
  VolumeIcon,
} from "./Icons";
import {
  requestReferenceAudio,
  type CoachFeedback,
  type RegisterKey,
  type TurnKind,
} from "../lib/api";

interface SavePhraseInput {
  expression: string;
  register: RegisterKey;
  originalUserLine: string;
  situationLabel: string;
  coachingNote: string;
  socialContextNote?: string;
}

interface CoachingPanelProps {
  feedback: CoachFeedback;
  userTranscript: string;
  situationLabel: string;
  turnKind: TurnKind;
  ttsProvider: "azure" | "kokoro";
  consented: boolean;
  savedExpressions: ReadonlySet<string>;
  loadingFollowup: boolean;
  followupError: string | null;
  onSavePhrase: (phrase: SavePhraseInput) => void;
  onRetrySameSituation: () => void;
  onRequestFollowup: () => void;
  onFinishSession: () => void;
  onRequestConsent: () => void;
}

const VOICE_OPTIONS: Record<"azure" | "kokoro", Array<{ id: string; label: string }>> = {
  azure: [
    { id: "en-GB-SoniaNeural", label: "Sonia (en-GB)" },
    { id: "en-GB-RyanNeural", label: "Ryan (en-GB)" },
  ],
  kokoro: [
    { id: "bf_emma", label: "Emma (British)" },
    { id: "bm_george", label: "George (British)" },
  ],
};

function meaningShiftLabel(shift: CoachFeedback["registers"]["polished"]["meaningShift"]): string {
  switch (shift) {
    case "softens":
      return "Softens your tone";
    case "strengthens":
      return "Strengthens your point";
    default:
      return "Preserves your meaning";
  }
}

function registerDisplayLabel(register: RegisterKey): string {
  switch (register) {
    case "everyday":
      return "Natural everyday";
    case "polished":
      return "Polished expressive";
    case "literary":
      return "Deliberately literary";
  }
}

export function CoachingPanel({
  feedback,
  userTranscript,
  situationLabel,
  turnKind,
  ttsProvider,
  consented,
  savedExpressions,
  loadingFollowup,
  followupError,
  onSavePhrase,
  onRetrySameSituation,
  onRequestFollowup,
  onFinishSession,
  onRequestConsent,
}: CoachingPanelProps) {
  const [activeRegister, setActiveRegister] = useState<RegisterKey>("polished");
  const voiceChoices = VOICE_OPTIONS[ttsProvider];
  const [selectedVoice, setSelectedVoice] = useState(voiceChoices[0].id);

  const [loadingAudio, setLoadingAudio] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [audioMeta, setAudioMeta] = useState<{
    url: string;
    forText: string;
    provider: "azure" | "kokoro";
    voice: string;
  } | null>(null);

  const audioUrlRef = useRef<string | null>(null);

  useEffect(() => {
    setSelectedVoice(VOICE_OPTIONS[ttsProvider][0].id);
  }, [ttsProvider]);

  useEffect(() => {
    return () => {
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
        audioUrlRef.current = null;
      }
    };
  }, []);

  // Reset active audio when coaching feedback changes
  useEffect(() => {
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    setAudioMeta(null);
    setAudioError(null);
    setActiveRegister("polished");
  }, [feedback]);

  const activePhrase =
    activeRegister === "everyday"
      ? feedback.registers.everyday.phrase
      : activeRegister === "polished"
        ? feedback.registers.polished.phrase
        : feedback.registers.literary.phrase;

  const activeNote =
    activeRegister === "everyday"
      ? feedback.registers.everyday.note
      : activeRegister === "polished"
        ? feedback.registers.polished.note
        : feedback.registers.literary.socialContext;

  const activeSocialContextNote =
    activeRegister === "literary" ? feedback.registers.literary.caution : undefined;

  const isActiveSaved = savedExpressions.has(activePhrase.trim().toLowerCase());

  async function handleGenerateReferenceAudio() {
    if (!consented) {
      return;
    }
    setLoadingAudio(true);
    setAudioError(null);

    const result = await requestReferenceAudio({
      text: activePhrase,
      voice: selectedVoice,
      register: activeRegister,
    });
    setLoadingAudio(false);

    if (!result.ok) {
      setAudioError(result.error);
      return;
    }

    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
    }
    const url = URL.createObjectURL(result.data.blob);
    audioUrlRef.current = url;
    setAudioMeta({
      url,
      forText: activePhrase,
      provider: result.data.provider,
      voice: result.data.voice || selectedVoice,
    });
  }

  return (
    <div className="coaching-stack" aria-live="polite">
      {/* YOUR TURN SUMMARY + ACKNOWLEDGEMENT */}
      <section className="stage-panel" aria-labelledby="coaching-overview-heading">
        <div className="stage-panel__head">
          <h2 id="coaching-overview-heading" className="field-label" style={{ margin: 0 }}>
            {turnKind === "retry"
              ? "Coaching on your retry (Take 2)"
              : turnKind === "followup"
                ? "Coaching on your unseen follow-up"
                : "Coaching on what you said"}
          </h2>
          {feedback.alreadyWorksWell && (
            <span className="status-badge status-badge--ok">
              Already natural · Option, not a correction
            </span>
          )}
        </div>

        <blockquote className="user-echo">
          <span className="user-echo__label">Your reviewed wording</span>
          <p className="user-echo__text">“{userTranscript}”</p>
        </blockquote>

        <p className="coaching-encouragement">{feedback.encouragement}</p>
        <p className="skill-tag">
          <strong>Skill focus:</strong> {feedback.skillFocus}
        </p>
      </section>

      {/* THREE-REGISTER LENSES (DIRECTION C SIGNATURE CONTROL) */}
      <section className="stage-panel" aria-labelledby="register-lenses-heading">
        <div className="stage-panel__head">
          <h2 id="register-lenses-heading" className="field-label" style={{ margin: 0 }}>
            Explore by register
          </h2>
          <span className="status-badge">Contemporary British English</span>
        </div>

        <div className="register-tabs" role="tablist" aria-label="Register lenses">
          <button
            type="button"
            role="tab"
            id="tab-polished"
            aria-selected={activeRegister === "polished"}
            aria-controls="panel-register"
            className={`register-tab ${activeRegister === "polished" ? "is-active" : ""}`}
            onClick={() => setActiveRegister("polished")}
          >
            Polished
          </button>
          <button
            type="button"
            role="tab"
            id="tab-everyday"
            aria-selected={activeRegister === "everyday"}
            aria-controls="panel-register"
            className={`register-tab ${activeRegister === "everyday" ? "is-active" : ""}`}
            onClick={() => setActiveRegister("everyday")}
          >
            Everyday
          </button>
          <button
            type="button"
            role="tab"
            id="tab-literary"
            aria-selected={activeRegister === "literary"}
            aria-controls="panel-register"
            className={`register-tab register-tab--literary ${
              activeRegister === "literary" ? "is-active" : ""
            }`}
            onClick={() => setActiveRegister("literary")}
          >
            Literary (opt-in)
          </button>
        </div>

        <div
          id="panel-register"
          role="tabpanel"
          aria-labelledby={`tab-${activeRegister}`}
          className={`register-card ${
            activeRegister === "literary" ? "register-card--literary" : ""
          }`}
        >
          <div className="register-card__meta">
            <span
              className={`status-badge ${
                activeRegister === "literary" ? "status-badge--literary" : ""
              }`}
            >
              {registerDisplayLabel(activeRegister)}
            </span>

            {activeRegister === "polished" && (
              <span className="meaning-pill">
                {meaningShiftLabel(feedback.registers.polished.meaningShift)}
              </span>
            )}
          </div>

          <p className="register-phrase">“{activePhrase}”</p>
          <p className="register-note">{activeNote}</p>

          {activeRegister === "polished" && (
            <p className="meaning-note">
              <strong>Meaning check:</strong> {feedback.registers.polished.meaningShiftNote}
            </p>
          )}

          {activeRegister === "literary" && (
            <div className="literary-caution">
              <p>
                <strong>When to tread carefully:</strong> {feedback.registers.literary.caution}
              </p>
            </div>
          )}

          <div className="btn-row" style={{ marginTop: "1rem" }}>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={isActiveSaved}
              onClick={() =>
                onSavePhrase({
                  expression: activePhrase,
                  register: activeRegister,
                  originalUserLine: userTranscript,
                  situationLabel,
                  coachingNote: activeNote,
                  socialContextNote: activeSocialContextNote,
                })
              }
            >
              {isActiveSaved ? <CheckIcon /> : <BookmarkIcon />}
              {isActiveSaved ? "Saved to phrase bank" : "Save this phrasing"}
            </button>
          </div>
        </div>

        {/* CLEARLY LABELLED AI REFERENCE AUDIO */}
        <div className="reference-audio-box" aria-labelledby="ref-audio-heading">
          <div className="stage-panel__head" style={{ marginBottom: "0.5rem" }}>
            <h3 id="ref-audio-heading" className="field-label" style={{ margin: 0 }}>
              AI-generated reference audio
            </h3>
            <span className="status-badge">
              {ttsProvider === "kokoro"
                ? "Local Kokoro · British voice"
                : "Azure Speech · British voice"}
            </span>
          </div>

          <p className="scene-brief" style={{ marginBottom: "0.75rem" }}>
            Hear rhythm and phrasing for the <strong>{registerDisplayLabel(activeRegister)}</strong>{" "}
            option. Reference audio is synthetic—never an actor recording, and never a requirement to
            change your own accent.
          </p>

          <div className="ref-audio-controls">
            <label className="voice-select-label" htmlFor="ref-voice-select">
              Voice
              <select
                id="ref-voice-select"
                className="voice-select"
                value={selectedVoice}
                onChange={(event) => setSelectedVoice(event.target.value)}
                disabled={loadingAudio}
              >
                {voiceChoices.map((voice) => (
                  <option key={voice.id} value={voice.id}>
                    {voice.label}
                  </option>
                ))}
              </select>
            </label>

            {consented ? (
              <button
                type="button"
                className="btn btn-secondary"
                disabled={loadingAudio}
                onClick={() => void handleGenerateReferenceAudio()}
              >
                <VolumeIcon />
                {loadingAudio ? "Generating reference audio…" : "Listen to reference audio"}
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onRequestConsent}
              >
                Enable external providers to listen
              </button>
            )}
          </div>

          {audioError && (
            <div className="alert-box" role="alert" style={{ marginTop: "0.85rem", marginBottom: 0 }}>
              <p className="alert-box__head">
                <AlertIcon />
                Reference audio unavailable
              </p>
              <p>{audioError}</p>
            </div>
          )}

          {audioMeta && (
            <div className="ref-audio-player" style={{ marginTop: "0.85rem" }}>
              <p className="ref-audio-caption">
                AI-generated reference audio ({audioMeta.provider === "kokoro" ? "Kokoro" : "Azure"}{" "}
                · {audioMeta.voice})
                {audioMeta.forText !== activePhrase
                  ? " — playing previous register; click Listen again for this one."
                  : ""}
              </p>
              <audio
                controls
                src={audioMeta.url}
                className="audio-player"
                aria-label="AI-generated reference audio player"
              />
            </div>
          )}
        </div>
      </section>

      {/* 1–2 FOCUSED IMPROVEMENTS (NEVER A WALL OF CORRECTIONS) */}
      <section className="stage-panel" aria-labelledby="improvements-heading">
        <div className="stage-panel__head">
          <h2 id="improvements-heading" className="field-label" style={{ margin: 0 }}>
            {feedback.improvements.length === 1
              ? "One useful idea to carry forward"
              : "Two useful ideas to carry forward"}
          </h2>
        </div>

        <ol className="improvement-list">
          {feedback.improvements.map((item, idx) => (
            <li key={`${item.title}-${idx}`} className="improvement-item">
              <p className="improvement-item__title">{item.title}</p>
              <p className="improvement-item__body">{item.explanation}</p>
              <p className="improvement-item__example">“{item.examplePhrase}”</p>
            </li>
          ))}
        </ol>

        {feedback.suggestedPhrases.length > 0 && (
          <div className="suggested-phrases">
            <p className="eyebrow" style={{ marginTop: "1rem" }}>
              Reusable expressions for your phrase bank
            </p>
            <ul className="suggested-list">
              {feedback.suggestedPhrases.map((item, idx) => {
                const alreadySaved = savedExpressions.has(item.expression.trim().toLowerCase());
                return (
                  <li key={`${item.expression}-${idx}`} className="suggested-row">
                    <div>
                      <p className="suggested-row__expr">“{item.expression}”</p>
                      <p className="suggested-row__meta">
                        <span>{registerDisplayLabel(item.register)}</span> · {item.note}
                        {item.socialContextNote ? ` (${item.socialContextNote})` : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      className="btn btn-secondary btn-compact"
                      disabled={alreadySaved}
                      onClick={() =>
                        onSavePhrase({
                          expression: item.expression,
                          register: item.register,
                          originalUserLine: userTranscript,
                          situationLabel,
                          coachingNote: item.note,
                          socialContextNote: item.socialContextNote,
                        })
                      }
                    >
                      {alreadySaved ? <CheckIcon size={14} /> : <BookmarkIcon size={14} />}
                      {alreadySaved ? "Saved" : "Save"}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        <p className="scope-disclaimer">{feedback.disclaimer}</p>
      </section>

      {/* STEP 6 & 7: RETRY + UNSEEN FOLLOW-UP */}
      <section className="stage-panel" aria-labelledby="next-step-heading">
        <h2 id="next-step-heading" className="field-label" style={{ margin: "0 0 0.45rem" }}>
          {turnKind === "followup" ? "Wrap up this session" : "Practise & transfer"}
        </h2>
        <p className="scene-brief" style={{ marginBottom: "1rem" }}>
          {turnKind === "followup"
            ? "You’ve tested the skill spontaneously in an unseen situation. Practise once more or log this completed session."
            : "Try the same situation once more aloud to make the rhythm feel yours, or jump straight to a brand-new unseen situation so you reuse the skill spontaneously."}
        </p>

        {followupError && (
          <div className="alert-box" role="alert">
            <p className="alert-box__head">
              <AlertIcon />
              Could not create unseen follow-up
            </p>
            <p>{followupError}</p>
          </div>
        )}

        <div className="btn-row">
          {turnKind !== "followup" ? (
            <>
              <button
                type="button"
                className="btn btn-primary"
                disabled={loadingFollowup}
                onClick={onRequestFollowup}
              >
                <ArrowRightIcon />
                {loadingFollowup ? "Creating unseen follow-up…" : "Try an unseen follow-up"}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={loadingFollowup}
                onClick={onRetrySameSituation}
              >
                <RefreshIcon />
                Practise again (Retry)
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                disabled={loadingFollowup}
                onClick={onFinishSession}
              >
                Finish session
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="btn btn-primary"
                onClick={onFinishSession}
              >
                <CheckIcon />
                Complete &amp; log session
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onRetrySameSituation}
              >
                <RefreshIcon />
                Practise follow-up again
              </button>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
