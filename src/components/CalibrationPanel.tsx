import { useState, type FormEvent } from "react";
import type { CalibrationData, ComfortLevel } from "../lib/storage";

interface CalibrationPanelProps {
  initialValue: CalibrationData | null;
  onSave: (value: CalibrationData) => void;
  onSkip: () => void;
}

const COMFORT_OPTIONS: Array<{ value: ComfortLevel; title: string; detail: string }> = [
  {
    value: "finding-footing",
    title: "Building ease in everyday conversation",
    detail: "Focus first on clear, natural everyday phrasing with one gentle expressive option.",
  },
  {
    value: "comfortable-everyday",
    title: "Comfortable day to day, wanting more polish & warmth",
    detail: "Keep everyday meaning intact while practising rhythm, idiomatic phrasing, and tact.",
  },
  {
    value: "confident-seeking-nuance",
    title: "Confident speaker exploring nuance, wit & register shifts",
    detail: "Spot subtle shifts in warmth, understatement, and when a literary turn lands—or overdoes it.",
  },
];

export function CalibrationPanel({
  initialValue,
  onSave,
  onSkip,
}: CalibrationPanelProps) {
  const [comfortLevel, setComfortLevel] = useState<ComfortLevel>(
    initialValue?.comfortLevel ?? "comfortable-everyday"
  );
  const [curiosityNote, setCuriosityNote] = useState(initialValue?.curiosityNote ?? "");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSave({
      comfortLevel,
      curiosityNote: curiosityNote.trim().slice(0, 240),
      updatedAt: new Date().toISOString(),
    });
  }

  return (
    <section className="drawer-panel" aria-labelledby="calibration-heading">
      <div className="drawer-inner">
        <div>
          <p className="eyebrow">Optional Calibration</p>
          <h2 id="calibration-heading" className="scene-title">
            Tell Saywell how you’d like coaching calibrated
          </h2>
          <p className="scene-brief" style={{ marginTop: "0.35rem" }}>
            Completely optional—Saywell never assumes your proficiency level. Stored locally in your browser only.
          </p>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="radio-stack" role="radiogroup" aria-label="Speaking comfort level">
            {COMFORT_OPTIONS.map((option) => (
              <label key={option.value} className="radio-option">
                <input
                  type="radio"
                  name="comfortLevel"
                  value={option.value}
                  checked={comfortLevel === option.value}
                  onChange={() => setComfortLevel(option.value)}
                />
                <span>
                  <strong>{option.title}</strong>
                  <span>{option.detail}</span>
                </span>
              </label>
            ))}
          </div>

          <div className="field-group">
            <label htmlFor="calibration-note" className="field-label">
              Anything specific you’d like to practise? (optional)
            </label>
            <input
              id="calibration-note"
              type="text"
              className="text-input"
              maxLength={240}
              placeholder="e.g. Sounding warmer when saying no, or telling short stories with better pacing"
              value={curiosityNote}
              onChange={(event) => setCuriosityNote(event.target.value)}
            />
          </div>

          <div className="btn-row">
            <button type="submit" className="btn btn-primary">
              Save calibration locally
            </button>
            <button type="button" className="btn btn-secondary" onClick={onSkip}>
              Skip for now
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
