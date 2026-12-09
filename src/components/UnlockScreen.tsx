import { useState, type FormEvent } from "react";
import { AlertIcon, LockIcon } from "./Icons";
import { loginWithPasscode } from "../lib/api";

interface UnlockScreenProps {
  authConfigured: boolean;
  onUnlocked: () => void;
}

export function UnlockScreen({ authConfigured, onUnlocked }: UnlockScreenProps) {
  const [passcode, setPasscode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!passcode.trim()) {
      setError("Please enter your passcode.");
      return;
    }
    setSubmitting(true);
    setError(null);
    const result = await loginWithPasscode(passcode);
    setSubmitting(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setPasscode("");
    onUnlocked();
  }

  return (
    <main className="gate-main">
      <section className="gate-card" aria-labelledby="unlock-heading">
        <p className="eyebrow">Personal Studio Access</p>
        <h1 id="unlock-heading" className="display-title">
          Unlock Saywell
        </h1>
        <p className="lead-copy">
          Saywell is a private personal practice studio. Enter your passcode to start an authenticated session and protect your server-side speech and coaching API keys.
        </p>

        {!authConfigured && (
          <div className="alert-box" role="alert">
            <p className="alert-box__head">
              <AlertIcon />
              Server passcode is not configured
            </p>
            <p>
              Server authentication is not configured yet. Configure the studio passcode and session secret in your server environment (see <code>.env.example</code>) before signing in.
            </p>
          </div>
        )}

        {error && (
          <div className="alert-box" role="alert">
            <p className="alert-box__head">
              <AlertIcon />
              Unable to unlock
            </p>
            <p>{error}</p>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate>
          <div className="field-group">
            <label htmlFor="saywell-passcode" className="field-label">
              Passcode
            </label>
            <input
              id="saywell-passcode"
              name="passcode"
              type="password"
              autoComplete="current-password"
              className="text-input"
              value={passcode}
              onChange={(event) => setPasscode(event.target.value)}
              disabled={submitting || !authConfigured}
              required
            />
          </div>

          <div className="btn-row">
            <button
              type="submit"
              className="btn btn-primary"
              disabled={submitting || !authConfigured}
            >
              <LockIcon />
              {submitting ? "Checking passcode…" : "Unlock studio"}
            </button>
          </div>
        </form>
      </section>
    </main>
  );
}
