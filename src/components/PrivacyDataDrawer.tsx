import { useState } from "react";
import { DownloadIcon } from "./Icons";
import type { ActivityEntry } from "../lib/storage";

interface PrivacyDataDrawerProps {
  consented: boolean;
  consentAcceptedAt: string | null;
  ttsProvider: "azure" | "kokoro";
  activity: readonly ActivityEntry[];
  onRevokeConsent: () => void;
  onEnableConsent: () => void;
  onExportData: () => void;
  onDeleteAllLocalData: () => void;
  onClose: () => void;
}

function formatDate(iso: string): string {
  return iso.slice(0, 10);
}

export function PrivacyDataDrawer({
  consented,
  consentAcceptedAt,
  ttsProvider,
  activity,
  onRevokeConsent,
  onEnableConsent,
  onExportData,
  onDeleteAllLocalData,
  onClose,
}: PrivacyDataDrawerProps) {
  const [confirmClear, setConfirmClear] = useState(false);

  return (
    <section className="drawer-panel" aria-labelledby="privacy-drawer-heading">
      <div className="drawer-inner">
        <div className="drawer-head">
          <div>
            <p className="eyebrow">Privacy, Consent &amp; Activity</p>
            <h2 id="privacy-drawer-heading" className="scene-title">
              Your data controls
            </h2>
            <p className="scene-brief" style={{ marginTop: "0.3rem" }}>
              External speech &amp; coaching consent:{" "}
              <strong>
                {consented
                  ? `Enabled (${consentAcceptedAt ? formatDate(consentAcceptedAt) : "active"})`
                  : "Local-only mode (no external calls)"}
              </strong>{" "}
              · Reference audio provider:{" "}
              <strong>
                {ttsProvider === "kokoro"
                  ? "Local Kokoro-82M"
                  : "Azure AI Speech Free F0 (no retention)"}
              </strong>
              . Raw voice recordings are never stored on any server or in browser storage.
            </p>
          </div>
          <button type="button" className="btn btn-ghost btn-compact" onClick={onClose}>
            Close
          </button>
        </div>

        <div className="btn-row">
          {consented ? (
            <button type="button" className="btn btn-secondary" onClick={onRevokeConsent}>
              Revoke external-provider consent
            </button>
          ) : (
            <button type="button" className="btn btn-primary" onClick={onEnableConsent}>
              Review / enable external providers
            </button>
          )}

          <button type="button" className="btn btn-secondary" onClick={onExportData}>
            <DownloadIcon />
            Export local data (JSON)
          </button>

          {!confirmClear ? (
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => setConfirmClear(true)}
            >
              Delete all local data
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                setConfirmClear(false);
                onDeleteAllLocalData();
              }}
            >
              Confirm permanent local wipe
            </button>
          )}
        </div>

        <div className="activity-section" aria-labelledby="activity-log-heading">
          <h3 id="activity-log-heading" className="field-label" style={{ margin: "0 0 0.25rem" }}>
            Practice activity ({activity.length} session{activity.length === 1 ? "" : "s"} logged)
          </h3>
          <p className="scene-brief" style={{ marginBottom: "0.7rem" }}>
            Activity counts only—tracks sessions you practised, not measured speaking improvement.
            No streaks or scores.
          </p>

          {activity.length === 0 ? (
            <p className="scene-brief">No completed sessions logged yet.</p>
          ) : (
            <ul className="activity-list">
              {activity.slice(0, 10).map((entry) => (
                <li key={entry.id} className="activity-row">
                  <div>
                    <p className="activity-row__title">{entry.situationCategory}</p>
                    <p className="activity-row__meta">
                      {formatDate(entry.completedAt)}
                      {entry.savedPhraseCount > 0
                        ? ` · ${entry.savedPhraseCount} phrase${entry.savedPhraseCount === 1 ? "" : "s"} saved`
                        : ""}
                    </p>
                  </div>
                  <div className="activity-badges">
                    {entry.didRetry && <span className="status-badge">Retry</span>}
                    {entry.didFollowUp && (
                      <span className="status-badge status-badge--ok">Unseen follow-up</span>
                    )}
                    {entry.usedTypingFallback && <span className="status-badge">Typed</span>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
