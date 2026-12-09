# Saywell — brand decision

Status: **approved (Direction C — Theatre Promptbook, 2026-12-05)** · Updated: 2026-12-05

## Inputs

- **Audience / job / domain / source of evidence (user-supplied, 2026-12-05):** Personal-use mobile-first speaking practice app for calm 5–10-minute sessions in natural, expressive, contemporary British English.
- **Desired character / anti-character (user-supplied, 2026-12-05):**
  - *Desired:* Calm, inviting, adult, encouraging, specific, respectful, warm, witty, grounded.
  - *Anti-character:* Aristocratic imagery, parchment backgrounds, ornate decoration, velvet curtains, comedy/tragedy masks, British caricatures (teacups, bowler hats, Union Jacks), red-pen corrections, fake pronunciation-score gauges, generic SaaS card grids.
- **Reference links / assets:** None supplied; original examples and minimal bespoke SVG icons only.
- **What is verified vs. inferred:**
  - *Verified (2026-12-05):* `Fraunces` and `Source Sans 3` are published under the **SIL Open Font License 1.1** (Google Fonts & Fontsource `@fontsource-variable/fraunces`, `@fontsource-variable/source-sans-3`; `Fraunces` has no Reserved Font Name; `Source Sans 3` has Reserved Font Name "Source", permitting unmodified self-hosting/bundling with license notice).
  - *Inferred (untested):* Audience fit, visual calm on real mobile/desktop screens, provisional color contrast ratios, and typeface legibility at target sizes—all must be tested in the disposable static prototype before locking tokens.

## Three genuinely different directions

| Direction | Why it fits | Distinctive behavior/shape | Font recommendation + rationale | Tradeoff |
| --- | --- | --- | --- | --- |
| **A. Conversation Margin** *(not selected)* | Quiet contemporary British paperback sensibility; generous breathing room for comparing original vs. alternative | Single-column editorial reading measure + vertical cadence margin rule pairing user transcript with 1–2 gentle margin notes | `Newsreader` (optical serif) + `Inter` / `Plus Jakarta Sans` — warm spoken cadence paired with neutral UI | Can feel overly quiet/text-heavy without strong editorial craft |
| **B. Radio Booth** *(not selected)* | Voice-first rehearsal studio emphasizing recording, listening back, and second takes | Pinned thumb-reachable audio transport dock + precision A/B take comparison strip (`Your voice` vs `Reference`) | `DM Sans` / `Instrument Sans` + `IBM Plex Mono` (timecodes/audio states only) | Feels more utilitarian/studio-tool than conversational |
| **C. Theatre Promptbook** *(shortlisted 2026-12-05)* | Clean modern playscript clarity highlighting social context, register shifts, and spontaneous follow-up turns | Structured **Scene Cue header** (`Who · Tone · Goal`) + segmented **Register Lenses** (`Everyday` / `Polished` / opt-in `Literary + social context note`) | `Fraunces` (restrained weight/softness for scene titles & featured expressive turns) + `Source Sans 3` (humanist sans for transcripts, coaching notes & controls) | Slightly more UI chrome than Direction A; requires discipline on narrow mobile viewports to remain serene |

### Subject anchor → design consequence → swap test

| Direction | Specific subject fact + source/status | Resulting design consequence | Swap test: what fails for an unrelated product? |
| --- | --- | --- | --- |
| **A** | Core loop compares what you said against 1 polished alternative + 1–2 concise notes (*user-supplied*) | Editorial reading measure with side-margin annotation rail rather than red-pen diffs or walls of feedback | In a stock tracker or calorie logger, an editorial margin-note reading rhythm stops making sense |
| **B** | Loop requires speaking aloud before seeing a model answer, replaying your take, hearing reference audio, and retrying (*user-supplied*) | Persistent bottom audio transport dock + explicit A/B track strip (`Your voice` vs `Reference`) | In a written note app or recipe site, a pinned take-comparison transport dock is pointless |
| **C** | Product distinguishes 3 registers, explains when phrasing sounds overly formal/sarcastic/unnatural, and tests transfer in an unseen follow-up (*user-supplied*) | Opens each round with a **Scene Cue band** (`Who · Tone · Goal`) and puts register shifts into explicit **Register Lenses** with `Literary` collapsed/opt-in by default | In a personal finance app or file manager, a social Scene Cue header and opt-in Register Lenses have no meaning |

## Representative screen composition (Direction C — Proposal, Unapproved)

Proposed static screen contract for the representative practice screen before building the disposable prototype:

| Screen / state | User task + primary action | Required content + reading order | Narrow (390px) and wide (1280px) structure | Signature expression | Failure or long-content handling |
| --- | --- | --- | --- | --- | --- |
| **1. Prompt & Respond (Step 1–2)** | Read an everyday situation and respond aloud (or via typing fallback) before seeing any model answer. Primary action: **Start recording** (with equal-clarity **Type instead** option). | 1) Step indicator (`Step 1 of 7 · Original turn`) + Phrase Bank link<br>2) **Scene Cue band** (`Who`, `Tone`, `Goal`)<br>3) Everyday situation prompt (original copy)<br>4) Recording stage (consent note if needed, Record button, live status/timer, `Type instead` toggle) | **Narrow:** Single serene vertical stack; sticky/thumb-reachable primary Record control; zero horizontal scroll.<br>**Wide:** Asymmetric 12-column editorial layout—left rail (`4 cols`) holds Scene Cue + step progress + saved-phrase drawer trigger; main stage (`8 cols`, capped `~62ch`) holds situation & speaking control. | Crisp bordered **Scene Cue band** with restrained `Fraunces` scene title and structured `Who · Tone · Goal` metadata separated by a clean hairline rule. | **Mic denied / unsupported:** Inline calm alert in the recording zone explaining why audio is unavailable, how to re-enable mic in Chrome, and elevating the clearly labelled **Type instead** textarea immediately—never blocking practice or faking audio. |
| **2. Review & Coaching (Step 3–6)** | Replay own recording, edit transcript if misheard, inspect polished alternative + 1–2 notes, optionally inspect Literary lens, listen to clearly labelled AI reference audio, save a phrase, and **Practise again (Retry)** or continue to **Unseen follow-up**. | 1) Your recording playback + editable transcript ("What you said")<br>2) **Register Lenses** segmented switcher (`Polished` default · `Everyday` · `Literary (optional)`)<br>3) Featured expressive phrasing + one-tap **Save to Phrase Bank**<br>4) **1–2 concise coaching notes** (preserving meaning & noting social context)<br>5) **Reference audio** player (explicitly labelled `AI reference audio · Contemporary British English`)<br>6) Primary CTA: **Practise again** + Secondary CTA: **Try unseen follow-up** | **Narrow:** Vertical sequence with compact segmented Register Lens control (no overflowing tabs); Literary lens includes explicit social-context warning banner when opened.<br>**Wide:** Left rail keeps Scene Cue + your original recording/transcript visible for effortless comparison; right main canvas presents Register Lenses, coaching notes, and reference audio. | **Register Lenses** strip with subtle typographic highlight on the 1–2 phrases that shifted tone (using muted fig-plum accent strictly for optional Literary social-context callout) + clean bookmark SVG action. | **Provider failure (transcription/coaching/TTS error) & long utterance:** Never displays fake feedback; keeps user's recording/transcript intact in an editable box with a clear retry action and specific error reason. Long 90s transcripts wrap cleanly inside an accessible scrollable/expandable region without pushing CTAs off-screen. |

- **Static composition and no-motion behavior to review:** **pending** (static layout approved first; no motion added until static prototype is approved).
- **Same task/content used across compared states:** Representative original scenario — *Politely turning down a colleague's last-minute Friday request while staying warm and cooperative* — supplied as original example copy (not a film quote).
- **Provisional color roles (contrast untested until prototype verification):**
  - Canvas: Chalk-white (`#FBFBF9`)
  - Elevated surface / Scene Cue tint: Warm stone-mist (`#F3F1EC`)
  - Primary ink: Deep ink-navy (`#172230`)
  - Muted secondary ink: Slate (`#4A5564`)
  - Literary context accent (strictly for opt-in Literary badge/callout): Muted fig-plum (`#5B3A4E`)
  - Primary practice / recording accent: Burnt sienna (`#B4532A`)
  - Semantic error / warning / success tokens: Defined separately from brand accent and WCAG AA checked before token lock.
- **Scope, sample authorization, and review evidence:** **pending** — awaiting user permission to create the disposable static HTML/CSS prototype (`prototype/direction-c.html`) covering mobile + desktop + failure state.

## Selection and proof

- **Human-selected direction / why / date / evidence:** Direction C (*Theatre Promptbook*) shortlisted and prototype approved by user on **2026-12-05** (`prototype/direction-c.html`).
- **Representative real-content mobile + desktop sample:** `prototype/direction-c.html` (covers Desktop `1180px`, Mobile `390px`, Prompt & Speak, Review & Register Lenses, Mic Denied fallback, and Provider Failure + Long Utterance). **Approved by user on 2026-12-05.**
- **Typeface license, language/scripts, readability, weights/fallback, load budget evidence:**
  - *Verified (2026-12-05):* `Fraunces` (SIL OFL 1.1, no RFN, self-hosted via `@fontsource-variable/fraunces`) and `Source Sans 3` (SIL OFL 1.1, RFN "Source", self-hosted via `@fontsource-variable/source-sans-3`). Latin script supported; self-hosting avoids third-party Google Fonts tracking requests.
  - *Fallback stacks:* Display `"Fraunces", Georgia, "Times New Roman", serif`; Body `"Source Sans 3", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`.
  - *Type scale:* Wordmark `1.35rem` (500), Scene Title `1.5rem` desktop / `1.25rem` mobile (500, `opsz 32, SOFT 30`), Spoken Prompt & Featured Phrasing `1.3rem` desktop / `1.125rem` mobile (400, line-height `1.45`), Body/Transcript `0.96875rem` (line-height `1.55`), Eyebrow/Label `0.75rem`–`0.8125rem` (600, uppercase tracking `0.07em`).
- **Token definitions / contrast checks / states / icon source and license (source of truth: `src/styles/tokens.css`):**
  - *Primitives & Semantic Roles (WCAG 2.2 AA contrast computed for opaque sRGB pairs, 2026-12-05):*
    - `--bg-canvas: #FBFBF9` (chalk-white), `--bg-surface: #F3F1EC` (warm stone-mist), `--bg-card: #FFFFFF`
    - `--ink-primary: #172230` (15.6:1 on canvas, 14.3:1 on surface — AAA)
    - `--ink-secondary: #475261` (7.6:1 on canvas, 7.0:1 on surface — AAA)
    - `--ink-muted: #5C6674` (5.6:1 on canvas, 5.1:1 on surface — AA+)
    - `--accent-practice: #A6441E` / hover `#8D3817` (`#FFFFFF` on `#A6441E` = 5.6:1; `#A6441E` on `#FBFBF9` = 5.4:1 — AA+)
    - `--accent-literary: #5B3A4E` (strictly for opt-in Literary register badge/callout: `#FFFFFF` on `#5B3A4E` = 9.5:1; `#5B3A4E` on `#FBFBF9` = 9.2:1 — AAA)
    - `--status-error: #9E2A2B` on `--status-error-bg: #FDF4F4` (6.6:1 — AA+)
    - `--status-success: #255C45` on `--status-success-bg: #F1F7F4` (7.3:1 — AAA)
    - `--border-hairline: #DFDBD2`, `--border-strong: #B5AFA4`, `--focus-ring: #172230` (`2px solid`, `2px` offset)
  - *Spacing, radius & grid:* 4px base scale (`0.25rem` to `3rem`); radii `4px` (`--radius-sm`), `8px` (`--radius-md`), `999px` (`--radius-pill`); mobile-first single column expanding at `860px` to asymmetric 2-column editorial workspace (`minmax(280px, 340px) minmax(0, 1fr)`, main stage capped `720px`).
  - *Icons:* Minimal bespoke inline SVG icons (`viewBox="0 0 24 24"`, `stroke="currentColor"`, `stroke-width="1.8–2"`, `aria-hidden="true"` inside named controls). Zero Unicode/emoji UI symbols.
  - *Motion:* No decorative animations by default. Functional audio level meter and focus transitions respect `@media (prefers-reduced-motion: reduce)`.
- **Reduced-motion / keyboard / touch / reflow results:** To be verified in real macOS Chrome during Slice 01–04 visual review and logged in `checks/REVIEW.md`.
- **Recognizable signature without relying on the logo alone:** Scene Cue band (`Who · Tone · Goal`) + segmented Register Lenses (`Polished` / `Everyday` / opt-in `Literary`).
- **Asset provenance:** Original copy and bespoke SVG icons only; no AI-generated raster images or third-party photography.
- **Representative sample approval:** **Approved by user on 2026-12-05** (`prototype/direction-c.html`).

## Brand voice

- **Tone:** Encouraging, specific, respectful, warm, subtly witty, adult.
- **Coaching rule:** Acknowledge when the user's original sentence is already natural and effective. Present polished alternatives as *options*, not corrections (e.g., *"‘I like this place’ is already warm and natural. If you want a touch more character, you might say ‘I’m rather fond of this place.’"*). Explicitly note when a suggestion softens or strengthens meaning, or when a phrase could sound overly formal, sarcastic, or unnatural.
- **When wit is off-limits:** Microphone permission denials, privacy/data-retention disclosures, authentication failures, provider outages, and data-deletion confirmations must be plain, calm, accurate, and zero-snark.
- **Terms to avoid:** "Wrong/incorrect" (for stylistic choices), "accent score", "pronunciation grade", "sound like a native/aristocrat", "level up / streak / XP".
