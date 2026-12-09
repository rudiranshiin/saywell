import { useEffect, useMemo, useState } from "react";
import { CalibrationPanel } from "./components/CalibrationPanel";
import { CoachingPanel } from "./components/CoachingPanel";
import { ConsentGate } from "./components/ConsentGate";
import {
  BookmarkIcon,
  CheckIcon,
  LockIcon,
  ShieldIcon,
  SlidersIcon,
} from "./components/Icons";
import { PhraseBankDrawer } from "./components/PhraseBankDrawer";
import { PrivacyDataDrawer } from "./components/PrivacyDataDrawer";
import { SpeakingStage, type ConfirmedTurn } from "./components/SpeakingStage";
import { UnlockScreen } from "./components/UnlockScreen";
import { EVERYDAY_SITUATIONS } from "./data/situations";
import {
  fetchHealth,
  fetchSession,
  logoutSession,
  requestCoaching,
  requestFollowup,
  type CoachFeedback,
  type FollowupSituation,
  type HealthStatus,
  type RegisterKey,
  type TurnKind,
} from "./lib/api";
import {
  clearAllLocalData,
  CONSENT_VERSION,
  hasValidConsent,
  loadLocalState,
  pickRevisitCue,
  saveLocalState,
  serializeExportJson,
  type ActivityEntry,
  type CalibrationData,
  type LocalAppState,
  type SavedPhrase,
} from "./lib/storage";

type ActiveDrawer = "none" | "calibration" | "privacy" | "phrases";
type SessionPhase = "speaking" | "coaching" | "completed";

function stepLabel(step: number): string {
  switch (step) {
    case 1:
      return "Step 1 of 7 · Everyday situation";
    case 2:
      return "Step 2 of 7 · Speak or type aloud";
    case 3:
      return "Step 3 of 7 · Replay & review transcript";
    case 4:
      return "Step 4 of 7 · Coaching & register lenses";
    case 5:
      return "Step 5 of 7 · Save useful expressions";
    case 6:
      return "Step 6 of 7 · Reference audio & retry";
    default:
      return "Step 7 of 7 · Unseen follow-up transfer";
  }
}

export function App() {
  const [loadingSession, setLoadingSession] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [authConfigured, setAuthConfigured] = useState(true);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const [localState, setLocalState] = useState<LocalAppState>(() => loadLocalState());
  const [selectedSituationId, setSelectedSituationId] = useState(EVERYDAY_SITUATIONS[0].id);
  const [speakingStep, setSpeakingStep] = useState<1 | 2 | 3>(1);
  const [activeDrawer, setActiveDrawer] = useState<ActiveDrawer>("none");
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Slice 03 session loop state
  const [phase, setPhase] = useState<SessionPhase>("speaking");
  const [turnKind, setTurnKind] = useState<TurnKind>("initial");
  const [stageInstance, setStageInstance] = useState(0);
  const [followupSituation, setFollowupSituation] = useState<FollowupSituation | null>(null);
  const [activeTurn, setActiveTurn] = useState<ConfirmedTurn | null>(null);
  const [firstAttempt, setFirstAttempt] = useState<{
    transcript: string;
    polishedExpression: string;
    skillFocus: string;
  } | null>(null);
  const [coaching, setCoaching] = useState<CoachFeedback | null>(null);
  const [loadingCoaching, setLoadingCoaching] = useState(false);
  const [coachingError, setCoachingError] = useState<string | null>(null);
  const [loadingFollowup, setLoadingFollowup] = useState(false);
  const [followupError, setFollowupError] = useState<string | null>(null);

  // Slice 04 revisit cue dismissal for the current browser session
  const [dismissedCueIds, setDismissedCueIds] = useState<Set<string>>(() => new Set());

  // Per-session activity flags (honest activity tracking only)
  const [sessionUsedTyping, setSessionUsedTyping] = useState(false);
  const [sessionDidRetry, setSessionDidRetry] = useState(false);
  const [sessionDidFollowUp, setSessionDidFollowUp] = useState(false);
  const [sessionSavedCount, setSessionSavedCount] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      const [sessionRes, healthRes] = await Promise.all([fetchSession(), fetchHealth()]);
      if (cancelled) {
        return;
      }
      if (!sessionRes.ok) {
        setServerError(sessionRes.error);
      } else {
        setAuthenticated(sessionRes.data.authenticated);
        setAuthConfigured(sessionRes.data.authConfigured);
      }
      if (healthRes.ok) {
        setHealth(healthRes.data);
      }
      setLoadingSession(false);
    }

    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, []);

  function updateLocalState(updater: (prev: LocalAppState) => LocalAppState) {
    setLocalState((prev) => {
      const next = updater(prev);
      saveLocalState(next);
      return next;
    });
  }

  function resetSessionForSituation(nextSituationId: string) {
    setSelectedSituationId(nextSituationId);
    setPhase("speaking");
    setTurnKind("initial");
    setFollowupSituation(null);
    setActiveTurn(null);
    setFirstAttempt(null);
    setCoaching(null);
    setLoadingCoaching(false);
    setCoachingError(null);
    setLoadingFollowup(false);
    setFollowupError(null);
    setSessionUsedTyping(false);
    setSessionDidRetry(false);
    setSessionDidFollowUp(false);
    setSessionSavedCount(0);
    setSpeakingStep(1);
    setStageInstance((n) => n + 1);
  }

  function handleAcceptConsent() {
    updateLocalState((prev) => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        consentAcceptedAt: new Date().toISOString(),
        consentVersion: CONSENT_VERSION,
        localOnlyMode: false,
      },
    }));
    setCoachingError(null);
    setStatusNotice("External speech and coaching consent recorded locally.");
  }

  function handleStayLocalOnly() {
    updateLocalState((prev) => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        consentAcceptedAt: null,
        consentVersion: null,
        localOnlyMode: true,
      },
    }));
    setStatusNotice("Local-only mode active. No audio or transcripts will be sent externally.");
  }

  function handleRevokeConsent() {
    updateLocalState((prev) => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        consentAcceptedAt: null,
        consentVersion: null,
        localOnlyMode: false,
      },
    }));
    setActiveDrawer("none");
    setStatusNotice("External-provider consent revoked.");
  }

  function handleSaveCalibration(calibration: CalibrationData) {
    updateLocalState((prev) => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        calibration,
      },
    }));
    setActiveDrawer("none");
    setStatusNotice("Optional calibration saved in your browser.");
  }

  function handleExportData() {
    const json = serializeExportJson(localState);
    const blob = new Blob([json], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `saywell-export-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setStatusNotice("Local phrase bank and activity exported as JSON.");
  }

  function handleDeleteAllLocalData() {
    const cleared = clearAllLocalData();
    setLocalState(cleared);
    setDismissedCueIds(new Set());
    setActiveDrawer("none");
    setStatusNotice("All local Saywell data, calibration, and consent preferences were deleted.");
  }

  async function handleSignOut() {
    await logoutSession();
    setAuthenticated(false);
    setActiveDrawer("none");
    setStatusNotice(null);
  }

  const consented = hasValidConsent(localState.preferences);
  const needsConsentDecision = authenticated && !consented && !localState.preferences.localOnlyMode;
  const ttsProvider = health?.ttsProvider ?? "azure";
  const baseSituation =
    EVERYDAY_SITUATIONS.find((item) => item.id === selectedSituationId) ?? EVERYDAY_SITUATIONS[0];
  const activeSituation = followupSituation ?? baseSituation;

  const savedExpressions = useMemo(
    () => new Set(localState.phrases.map((item) => item.expression.trim().toLowerCase())),
    [localState.phrases]
  );

  const revisitCue = useMemo(
    () => pickRevisitCue(localState.phrases, dismissedCueIds),
    [localState.phrases, dismissedCueIds]
  );

  const currentStep: number =
    phase === "completed"
      ? 7
      : turnKind === "followup"
        ? 7
        : turnKind === "retry"
          ? 6
          : phase === "coaching"
            ? sessionSavedCount > 0
              ? 5
              : 4
            : speakingStep;

  async function handleTurnConfirmed(turn: ConfirmedTurn) {
    setActiveTurn(turn);
    if (turn.usedTypingFallback) {
      setSessionUsedTyping(true);
    }

    if (!consented) {
      setCoachingError(
        "External coaching is paused in local-only mode. Enable external provider consent to receive AI coaching on your transcript."
      );
      return;
    }

    setLoadingCoaching(true);
    setCoachingError(null);
    setFollowupError(null);

    const result = await requestCoaching({
      situation: {
        id: activeSituation.id,
        category: activeSituation.category,
        categoryLabel: activeSituation.categoryLabel,
        title: activeSituation.title,
        who: activeSituation.who,
        tone: activeSituation.tone,
        goal: activeSituation.goal,
        brief: activeSituation.brief,
        openingLine: activeSituation.openingLine,
      },
      userTranscript: turn.transcript,
      calibration: localState.preferences.calibration,
      turnKind,
      previousAttempt: firstAttempt ?? undefined,
    });

    setLoadingCoaching(false);

    if (!result.ok) {
      setCoachingError(result.error);
      return;
    }

    if (turnKind === "initial") {
      setFirstAttempt({
        transcript: turn.transcript,
        polishedExpression: result.data.registers.polished.phrase,
        skillFocus: result.data.skillFocus,
      });
    } else if (turnKind === "retry") {
      setSessionDidRetry(true);
    } else if (turnKind === "followup") {
      setSessionDidFollowUp(true);
    }

    setCoaching(result.data);
    setPhase("coaching");
    setStatusNotice(null);
  }

  function handleSavePhrase(input: {
    expression: string;
    register: RegisterKey;
    originalUserLine: string;
    situationLabel: string;
    coachingNote: string;
    socialContextNote?: string;
  }) {
    const normalized = input.expression.trim().toLowerCase();
    if (savedExpressions.has(normalized)) {
      return;
    }
    const newPhrase: SavedPhrase = {
      id: `phrase-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      expression: input.expression.trim(),
      register: input.register,
      originalUserLine: input.originalUserLine,
      situationLabel: input.situationLabel,
      coachingNote: input.coachingNote,
      socialContextNote: input.socialContextNote,
      savedAt: new Date().toISOString(),
      revisitCount: 0,
    };
    updateLocalState((prev) => ({
      ...prev,
      phrases: [newPhrase, ...prev.phrases],
    }));
    setSessionSavedCount((count) => count + 1);
    setStatusNotice("Saved expression to your local phrase bank.");
  }

  function handleMarkPhraseRevisited(phraseId: string, dismissCueAfter = false) {
    const nowIso = new Date().toISOString();
    updateLocalState((prev) => ({
      ...prev,
      phrases: prev.phrases.map((item) =>
        item.id === phraseId
          ? {
              ...item,
              revisitCount: item.revisitCount + 1,
              lastRevisitedAt: nowIso,
            }
          : item
      ),
    }));
    if (dismissCueAfter) {
      setDismissedCueIds((prev) => {
        const next = new Set(prev);
        next.add(phraseId);
        return next;
      });
    }
    setStatusNotice("Marked phrase as revisited.");
  }

  function handleDeletePhrase(phraseId: string) {
    updateLocalState((prev) => ({
      ...prev,
      phrases: prev.phrases.filter((item) => item.id !== phraseId),
    }));
    setStatusNotice("Removed expression from your local phrase bank.");
  }

  function handleDismissRevisitCue(phraseId: string) {
    setDismissedCueIds((prev) => {
      const next = new Set(prev);
      next.add(phraseId);
      return next;
    });
  }

  function handleRetrySameSituation() {
    if (turnKind !== "followup") {
      setTurnKind("retry");
      setSessionDidRetry(true);
    }
    setCoaching(null);
    setCoachingError(null);
    setFollowupError(null);
    setPhase("speaking");
    setSpeakingStep(1);
    setStageInstance((n) => n + 1);
    setStatusNotice(
      turnKind === "followup"
        ? "Try the unseen follow-up again aloud in your own voice."
        : "Take 2 ready—say it again aloud without reading a script."
    );
  }

  async function handleRequestFollowup() {
    if (!coaching) {
      return;
    }
    if (!consented) {
      setFollowupError(
        "Unseen follow-up generation is paused in local-only mode. Enable external provider consent to continue."
      );
      return;
    }

    setLoadingFollowup(true);
    setFollowupError(null);

    const result = await requestFollowup({
      previousSituation: {
        id: baseSituation.id,
        title: baseSituation.title,
        categoryLabel: baseSituation.categoryLabel,
        goal: baseSituation.goal,
      },
      skillFocus: coaching.skillFocus,
      learnedExpression: coaching.registers.polished.phrase,
      calibration: localState.preferences.calibration,
    });

    setLoadingFollowup(false);

    if (!result.ok) {
      setFollowupError(result.error);
      return;
    }

    setFollowupSituation(result.data);
    setTurnKind("followup");
    setCoaching(null);
    setCoachingError(null);
    setActiveTurn(null);
    setPhase("speaking");
    setSpeakingStep(1);
    setStageInstance((n) => n + 1);
    setStatusNotice("New unseen follow-up ready—reuse the skill spontaneously in a fresh setting.");
  }

  function handleFinishSession() {
    const entry: ActivityEntry = {
      id: `session-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      completedAt: new Date().toISOString(),
      situationId: baseSituation.id,
      situationCategory: baseSituation.categoryLabel,
      usedTypingFallback: sessionUsedTyping,
      didRetry: sessionDidRetry,
      didFollowUp: sessionDidFollowUp,
      savedPhraseCount: sessionSavedCount,
    };

    updateLocalState((prev) => ({
      ...prev,
      activity: [entry, ...prev.activity],
    }));
    setPhase("completed");
    setStatusNotice("Practice session logged locally.");
  }

  const speakingStageKey = `${activeSituation.id}-${turnKind}-${stageInstance}`;

  return (
    <div className="app-shell">
      <header className="app-header">
        <a href="#main-content" className="wordmark">
          <span className="wordmark__name">Saywell</span>
          <span className="wordmark__sub">Spoken English Studio</span>
        </a>

        {authenticated && (
          <nav className="header-actions" aria-label="Studio controls">
            <button
              type="button"
              className="nav-btn"
              aria-expanded={activeDrawer === "calibration"}
              onClick={() =>
                setActiveDrawer((prev) => (prev === "calibration" ? "none" : "calibration"))
              }
            >
              <SlidersIcon />
              Calibration
            </button>
            <button
              type="button"
              className="nav-btn"
              aria-expanded={activeDrawer === "phrases"}
              onClick={() =>
                setActiveDrawer((prev) => (prev === "phrases" ? "none" : "phrases"))
              }
            >
              <BookmarkIcon />
              Phrase bank
              <span className="count-pill">{localState.phrases.length}</span>
            </button>
            <button
              type="button"
              className="nav-btn"
              aria-expanded={activeDrawer === "privacy"}
              onClick={() =>
                setActiveDrawer((prev) => (prev === "privacy" ? "none" : "privacy"))
              }
            >
              <ShieldIcon />
              Privacy &amp; data
            </button>
            <button type="button" className="nav-btn" onClick={handleSignOut}>
              <LockIcon />
              Lock
            </button>
          </nav>
        )}
      </header>

      {loadingSession ? (
        <main id="main-content" className="gate-main">
          <section className="gate-card" aria-live="polite">
            <p className="eyebrow">Saywell</p>
            <h1 className="display-title">Checking session…</h1>
            <p className="lead-copy">Verifying your authenticated studio session.</p>
          </section>
        </main>
      ) : serverError ? (
        <main id="main-content" className="gate-main">
          <section className="gate-card" role="alert">
            <p className="eyebrow">Connection Issue</p>
            <h1 className="display-title">Could not verify session</h1>
            <p className="lead-copy">{serverError}</p>
            <div className="btn-row">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => window.location.reload()}
              >
                Try again
              </button>
            </div>
          </section>
        </main>
      ) : !authenticated ? (
        <UnlockScreen
          authConfigured={authConfigured}
          onUnlocked={() => setAuthenticated(true)}
        />
      ) : needsConsentDecision ? (
        <ConsentGate
          ttsProvider={ttsProvider}
          onAccept={handleAcceptConsent}
          onStayLocalOnly={handleStayLocalOnly}
        />
      ) : (
        <>
          <div className="step-strip" aria-live="polite">
            <span>{stepLabel(currentStep)}</span>
            <div className="step-dots" aria-hidden="true">
              {[1, 2, 3, 4, 5, 6, 7].map((step) => (
                <span
                  key={step}
                  className={`step-dot ${
                    step < currentStep ? "is-done" : step === currentStep ? "is-active" : ""
                  }`}
                />
              ))}
            </div>
          </div>

          {activeDrawer === "calibration" && (
            <CalibrationPanel
              initialValue={localState.preferences.calibration}
              onSave={handleSaveCalibration}
              onSkip={() => setActiveDrawer("none")}
            />
          )}

          {activeDrawer === "phrases" && (
            <PhraseBankDrawer
              phrases={localState.phrases}
              consented={consented}
              ttsProvider={ttsProvider}
              onMarkRevisited={(id) => handleMarkPhraseRevisited(id, false)}
              onDeletePhrase={handleDeletePhrase}
              onClose={() => setActiveDrawer("none")}
            />
          )}

          {activeDrawer === "privacy" && (
            <PrivacyDataDrawer
              consented={consented}
              consentAcceptedAt={localState.preferences.consentAcceptedAt}
              ttsProvider={ttsProvider}
              activity={localState.activity}
              onRevokeConsent={handleRevokeConsent}
              onEnableConsent={handleAcceptConsent}
              onExportData={handleExportData}
              onDeleteAllLocalData={handleDeleteAllLocalData}
              onClose={() => setActiveDrawer("none")}
            />
          )}

          <div className="workspace">
            <aside className="cue-rail" aria-label="Scene context">
              <div>
                <p className="eyebrow">
                  {followupSituation
                    ? "Step 7 · Unseen Follow-up"
                    : `Scene Cue · ${activeSituation.categoryLabel}`}
                </p>
                <h1 className="scene-title">{activeSituation.title}</h1>
              </div>

              <dl className="cue-meta">
                <div className="cue-meta__row">
                  <dt>Who</dt>
                  <dd>{activeSituation.who}</dd>
                </div>
                <div className="cue-meta__row">
                  <dt>Tone</dt>
                  <dd>{activeSituation.tone}</dd>
                </div>
                <div className="cue-meta__row">
                  <dt>Goal</dt>
                  <dd>{activeSituation.goal}</dd>
                </div>
              </dl>

              <p className="scene-brief">{activeSituation.brief}</p>

              {revisitCue && phase === "speaking" && (
                <section className="revisit-cue" aria-labelledby="revisit-cue-heading">
                  <p id="revisit-cue-heading" className="eyebrow" style={{ marginBottom: "0.25rem" }}>
                    Optional revisit cue
                  </p>
                  <p className="revisit-cue__expr">“{revisitCue.expression}”</p>
                  <p className="revisit-cue__note">
                    From your phrase bank—no need to force it in, just keep it handy if it fits
                    naturally.
                  </p>
                  <div className="revisit-cue__actions">
                    <button
                      type="button"
                      className="btn btn-secondary btn-compact"
                      onClick={() => handleMarkPhraseRevisited(revisitCue.id, true)}
                    >
                      <CheckIcon size={14} />
                      Mark revisited
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-compact"
                      onClick={() => handleDismissRevisitCue(revisitCue.id)}
                    >
                      Not today
                    </button>
                  </div>
                </section>
              )}

              <p className="privacy-note">
                <LockIcon />
                <span>
                  Raw audio stays in browser memory only and is never stored by Saywell. Your own accent is always kept as yours.
                </span>
              </p>
            </aside>

            <main id="main-content" className="main-stage">
              {statusNotice && (
                <div className="alert-box alert-box--success" role="status">
                  <p className="alert-box__head">{statusNotice}</p>
                </div>
              )}

              <div className="situation-strip" role="group" aria-label="Choose an everyday situation">
                {EVERYDAY_SITUATIONS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="situation-chip"
                    aria-pressed={!followupSituation && item.id === baseSituation.id}
                    onClick={() => resetSessionForSituation(item.id)}
                  >
                    {item.categoryLabel}
                  </button>
                ))}
              </div>

              {phase === "speaking" && (
                <SpeakingStage
                  key={speakingStageKey}
                  situationId={speakingStageKey}
                  partnerLabel={activeSituation.partnerLabel}
                  openingLine={activeSituation.openingLine}
                  turnHint={
                    followupSituation
                      ? `Transfer focus: ${followupSituation.transferHint}`
                      : turnKind === "retry" && firstAttempt
                        ? `Take 2 — practise the same moment aloud in your own voice (skill focus: ${firstAttempt.skillFocus}).`
                        : undefined
                  }
                  confirmLabel={
                    turnKind === "followup"
                      ? "Get follow-up coaching"
                      : turnKind === "retry"
                        ? "Get coaching on Take 2"
                        : "Get coaching"
                  }
                  submitting={loadingCoaching}
                  submitError={coachingError}
                  consented={consented}
                  onRequestConsent={handleRevokeConsent}
                  onStepChange={setSpeakingStep}
                  onTurnConfirmed={(turn) => void handleTurnConfirmed(turn)}
                />
              )}

              {phase === "coaching" && coaching && activeTurn && (
                <CoachingPanel
                  feedback={coaching}
                  userTranscript={activeTurn.transcript}
                  situationLabel={activeSituation.title}
                  turnKind={turnKind}
                  ttsProvider={ttsProvider}
                  consented={consented}
                  savedExpressions={savedExpressions}
                  loadingFollowup={loadingFollowup}
                  followupError={followupError}
                  onSavePhrase={handleSavePhrase}
                  onRetrySameSituation={handleRetrySameSituation}
                  onRequestFollowup={() => void handleRequestFollowup()}
                  onFinishSession={handleFinishSession}
                  onRequestConsent={handleRevokeConsent}
                />
              )}

              {phase === "completed" && (
                <section className="stage-panel" aria-labelledby="session-complete-heading">
                  <div className="stage-panel__head">
                    <h2 id="session-complete-heading" className="scene-title">
                      Session logged
                    </h2>
                    <span className="status-badge status-badge--ok">
                      <CheckIcon size={14} />
                      Saved locally
                    </span>
                  </div>
                  <p className="lead-copy" style={{ marginBottom: "0.85rem" }}>
                    You completed <strong>{baseSituation.title}</strong>
                    {sessionDidRetry ? " with a retry" : ""}
                    {sessionDidFollowUp ? " and an unseen follow-up" : ""}.{" "}
                    {sessionSavedCount > 0
                      ? `Saved ${sessionSavedCount} expression${sessionSavedCount === 1 ? "" : "s"} to your phrase bank.`
                      : "You can save expressions anytime in future sessions."}
                  </p>
                  <p className="scope-disclaimer" style={{ marginTop: 0, marginBottom: "1rem", borderTop: 0, paddingTop: 0 }}>
                    Local activity records practice sessions completed ({localState.activity.length} total). It is an activity log only—not a claim of measured speaking improvement.
                  </p>
                  <div className="btn-row">
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => {
                        const currentIndex = EVERYDAY_SITUATIONS.findIndex(
                          (item) => item.id === baseSituation.id
                        );
                        const nextSituation =
                          EVERYDAY_SITUATIONS[(currentIndex + 1) % EVERYDAY_SITUATIONS.length];
                        resetSessionForSituation(nextSituation.id);
                      }}
                    >
                      Start next situation
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => resetSessionForSituation(baseSituation.id)}
                    >
                      Practise this situation again
                    </button>
                  </div>
                </section>
              )}
            </main>
          </div>
        </>
      )}
    </div>
  );
}
