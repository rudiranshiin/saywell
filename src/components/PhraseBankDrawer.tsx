import { useEffect, useMemo, useRef, useState } from "react";
import { AlertIcon, CheckIcon, TrashIcon, VolumeIcon } from "./Icons";
import { requestReferenceAudio, type RegisterKey } from "../lib/api";
import type { SavedPhrase } from "../lib/storage";

type FilterValue = "all" | RegisterKey;
type SortValue = "newest" | "least-revisited";

interface PhraseBankDrawerProps {
  phrases: readonly SavedPhrase[];
  consented: boolean;
  ttsProvider: "azure" | "kokoro";
  onMarkRevisited: (id: string) => void;
  onDeletePhrase: (id: string) => void;
  onClose: () => void;
}

function registerLabel(register: RegisterKey): string {
  switch (register) {
    case "everyday":
      return "Everyday";
    case "polished":
      return "Polished";
    case "literary":
      return "Literary";
  }
}

export function PhraseBankDrawer({
  phrases,
  consented,
  ttsProvider,
  onMarkRevisited,
  onDeletePhrase,
  onClose,
}: PhraseBankDrawerProps) {
  const [filter, setFilter] = useState<FilterValue>("all");
  const [sortBy, setSortBy] = useState<SortValue>("newest");
  const [loadingAudioId, setLoadingAudioId] = useState<string | null>(null);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [playingAudio, setPlayingAudio] = useState<{
    phraseId: string;
    url: string;
    provider: "azure" | "kokoro";
    voice: string;
  } | null>(null);

  const audioUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
        audioUrlRef.current = null;
      }
    };
  }, []);

  const visiblePhrases = useMemo(() => {
    const filtered =
      filter === "all" ? [...phrases] : phrases.filter((item) => item.register === filter);

    if (sortBy === "least-revisited") {
      return filtered.sort((a, b) => {
        const aTime = a.lastRevisitedAt ? Date.parse(a.lastRevisitedAt) : 0;
        const bTime = b.lastRevisitedAt ? Date.parse(b.lastRevisitedAt) : 0;
        if (aTime !== bTime) {
          return aTime - bTime;
        }
        return a.revisitCount - b.revisitCount;
      });
    }

    return filtered.sort((a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt));
  }, [phrases, filter, sortBy]);

  async function handlePlayPhrase(phrase: SavedPhrase) {
    if (!consented) {
      return;
    }
    setLoadingAudioId(phrase.id);
    setAudioError(null);

    const res = await requestReferenceAudio({
      text: phrase.expression,
      register: phrase.register,
    });
    setLoadingAudioId(null);

    if (!res.ok) {
      setAudioError(res.error);
      return;
    }

    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
    }
    const url = URL.createObjectURL(res.data.blob);
    audioUrlRef.current = url;
    setPlayingAudio({
      phraseId: phrase.id,
      url,
      provider: res.data.provider,
      voice: res.data.voice,
    });
  }

  return (
    <section className="drawer-panel" aria-labelledby="phrases-drawer-heading">
      <div className="drawer-inner">
        <div className="drawer-head">
          <div>
            <p className="eyebrow">Personal Phrase Bank</p>
            <h2 id="phrases-drawer-heading" className="scene-title">
              Saved expressions ({phrases.length})
            </h2>
            <p className="scene-brief" style={{ marginTop: "0.3rem" }}>
              Keep phrases that fit your own voice. Stored locally in your browser; one un-revisited
              expression may surface gently as an optional cue in later sessions.
            </p>
          </div>
          <button type="button" className="btn btn-ghost btn-compact" onClick={onClose}>
            Close
          </button>
        </div>

        {phrases.length > 0 && (
          <div className="phrase-toolbar">
            <div className="filter-strip" role="group" aria-label="Filter phrases by register">
              {(["all", "polished", "everyday", "literary"] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  className="situation-chip"
                  aria-pressed={filter === option}
                  onClick={() => setFilter(option)}
                >
                  {option === "all" ? "All registers" : registerLabel(option)}
                </button>
              ))}
            </div>

            <label className="sort-select-label" htmlFor="phrase-sort-select">
              Sort
              <select
                id="phrase-sort-select"
                className="voice-select voice-select--compact"
                value={sortBy}
                onChange={(event) => setSortBy(event.target.value as SortValue)}
              >
                <option value="newest">Newest saved</option>
                <option value="least-revisited">Least recently revisited</option>
              </select>
            </label>
          </div>
        )}

        {audioError && (
          <div className="alert-box" role="alert" style={{ marginBottom: 0 }}>
            <p className="alert-box__head">
              <AlertIcon />
              Reference audio unavailable
            </p>
            <p>{audioError}</p>
          </div>
        )}

        {phrases.length === 0 ? (
          <p className="scene-brief">
            No saved phrases yet. Bookmark any expression during coaching to build your personal
            collection.
          </p>
        ) : visiblePhrases.length === 0 ? (
          <p className="scene-brief">
            No saved expressions match the <strong>{registerLabel(filter as RegisterKey)}</strong>{" "}
            filter yet.
          </p>
        ) : (
          <ul className="phrase-bank-list">
            {visiblePhrases.map((phrase) => (
              <li key={phrase.id} className="phrase-bank-card">
                <div className="phrase-bank-card__top">
                  <span
                    className={`status-badge ${
                      phrase.register === "literary" ? "status-badge--literary" : ""
                    }`}
                  >
                    {registerLabel(phrase.register)}
                  </span>
                  <span className="phrase-bank-card__revisit">
                    {phrase.revisitCount === 0
                      ? "Not revisited yet"
                      : `Revisited ${phrase.revisitCount} time${phrase.revisitCount === 1 ? "" : "s"}`}
                  </span>
                </div>

                <p className="phrase-preview-item__expr">“{phrase.expression}”</p>
                <p className="phrase-preview-item__meta">{phrase.coachingNote}</p>

                {phrase.socialContextNote && (
                  <p className="phrase-bank-card__caution">
                    <strong>Social context:</strong> {phrase.socialContextNote}
                  </p>
                )}

                <p className="phrase-bank-card__origin">
                  From <em>{phrase.situationLabel}</em> · Your line: “{phrase.originalUserLine}”
                </p>

                {playingAudio?.phraseId === phrase.id && (
                  <div className="ref-audio-player" style={{ marginTop: "0.65rem" }}>
                    <p className="ref-audio-caption">
                      AI-generated reference audio (
                      {playingAudio.provider === "kokoro" ? "Kokoro" : "Azure"} ·{" "}
                      {playingAudio.voice || ttsProvider})
                    </p>
                    <audio
                      controls
                      src={playingAudio.url}
                      className="audio-player"
                      aria-label={`Reference audio for ${phrase.expression}`}
                    />
                  </div>
                )}

                <div className="phrase-bank-card__actions">
                  <button
                    type="button"
                    className="btn btn-secondary btn-compact"
                    onClick={() => onMarkRevisited(phrase.id)}
                  >
                    <CheckIcon size={14} />
                    Mark revisited
                  </button>

                  {consented && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-compact"
                      disabled={loadingAudioId === phrase.id}
                      onClick={() => void handlePlayPhrase(phrase)}
                    >
                      <VolumeIcon size={14} />
                      {loadingAudioId === phrase.id ? "Generating…" : "Listen"}
                    </button>
                  )}

                  <button
                    type="button"
                    className="btn btn-ghost btn-compact"
                    aria-label={`Delete saved phrase: ${phrase.expression}`}
                    onClick={() => onDeletePhrase(phrase.id)}
                  >
                    <TrashIcon />
                    Remove
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
