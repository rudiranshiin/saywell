import { ShieldIcon } from "./Icons";

interface ConsentGateProps {
  ttsProvider: "azure" | "kokoro";
  onAccept: () => void;
  onStayLocalOnly: () => void;
}

export function ConsentGate({
  ttsProvider,
  onAccept,
  onStayLocalOnly,
}: ConsentGateProps) {
  return (
    <main className="gate-main">
      <section className="gate-card gate-card--wide" aria-labelledby="consent-heading">
        <p className="eyebrow">Privacy &amp; External Providers</p>
        <h1 id="consent-heading" className="display-title">
          Before sending recordings or transcripts
        </h1>
        <p className="lead-copy">
          Saywell asks your permission before sending any audio or text outside your browser. You can revoke this consent or delete all local data at any time.
        </p>

        <ul className="disclosure-list">
          <li>
            <strong>No persistent raw-audio storage in Saywell</strong>
            Your recordings stay in browser memory for playback during your turn and are discarded when you move on or refresh. Saywell never stores your audio on a server or database.
          </li>
          <li>
            <strong>Speech-to-text via OpenAI (<code>/v1/audio/transcriptions</code>)</strong>
            When you speak aloud, audio is sent transiently through Saywell’s server to OpenAI for transcription. Per OpenAI’s API data controls (verified 2026-12-05), transcription inputs are not used to train models and have <strong>no abuse-monitoring or application-state retention</strong>.
          </li>
          <li>
            <strong>Coaching &amp; unseen follow-ups via OpenAI</strong>
            Your reviewed transcript is sent to OpenAI with <code>store: false</code>. Per OpenAI’s API policy (verified 2026-12-05), API data is not used to train foundation models by default, and standard accounts retain abuse-monitoring logs for up to <strong>30 days</strong>.
          </li>
          <li>
            <strong>
              Clearly labelled AI reference audio (
              {ttsProvider === "kokoro"
                ? "Local Mac mini Kokoro-82M"
                : "Microsoft Azure AI Speech Free F0"}
              )
            </strong>
            {ttsProvider === "kokoro"
              ? "Reference audio is synthesised locally on your configured Kokoro-82M endpoint. It is always labelled as AI-generated—never a human recording or actor impersonation."
              : "Short example phrases are sent to Azure AI Speech real-time REST TTS (contemporary British English neural voices). Per Microsoft’s documented policy (verified 2026-12-05), real-time TTS text and audio are not stored or retained and are not used to improve Speech models. Reference audio is always clearly labelled as AI-generated."}
          </li>
          <li>
            <strong>Your accent stays yours</strong>
            Saywell never invents pronunciation scores or claims to grade pronunciation from text transcripts.
          </li>
        </ul>

        <div className="btn-row">
          <button type="button" className="btn btn-primary" onClick={onAccept}>
            <ShieldIcon />
            I understand — enable external speech &amp; coaching
          </button>
          <button type="button" className="btn btn-secondary" onClick={onStayLocalOnly}>
            Stay local-only (browse prompts without external calls)
          </button>
        </div>
      </section>
    </main>
  );
}
