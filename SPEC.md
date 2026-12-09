# Saywell — specification

Status: **approved (2026-12-05)** · Intent approval: approved (2026-12-05) · Updated: 2026-12-05

## Scope and actors

- **Linked intent:** `INTENT.md` — personal-use mobile-first speaking practice app for calm 5–10-minute sessions in natural, expressive, contemporary British English.
- **Actors & trust boundaries:**
  - *Single authenticated user (owner):* Unlocks the hosted app via a server-verified single-user passcode/login session (`HttpOnly`, `Secure`, `SameSite=Lax` signed cookie), grants explicit consent before external OpenAI calls, practises speaking/typing, manages local phrase bank & activity log.
  - *Unauthenticated public visitor:* Can see only the minimal unlock/sign-in screen; **cannot** invoke any OpenAI-backed API endpoint (`/api/transcribe`, `/api/coach`, `/api/reference-audio`, `/api/followup`).
  - *Saywell server (Vercel Serverless Functions / local dev API):* Holds `OPENAI_API_KEY` and session signing secret exclusively server-side; enforces auth, body-size limits, rate/spend caps, schema validation, and explicit `store: false` where applicable; persists **no** raw audio.
  - *External provider (OpenAI API):* Receives transient audio/text only after user authentication and explicit in-app consent.
- **In scope (Slice 1 — First Approved Slice):**
  1. Passcode unlock gate + explicit one-time/revocable OpenAI privacy & retention consent screen.
  2. Optional skippable calibration (stored locally: self-reported comfort & register curiosity; never assumed).
  3. Complete 7-step speaking practice loop for a curated set of everyday situations (meeting someone, making a request, politely disagreeing, telling a story, expressing appreciation):
     - Step 1: Present Scene Cue (`Who · Tone · Goal`) and everyday situation before showing any model answer.
     - Step 2: Speak aloud via `MediaRecorder` (with live level bar, timer, Stop, Cancel, max 90s / 3.5 MB cap) OR clearly labelled **Type instead** fallback.
     - Step 3: Replay own recording (local in-memory blob URL only; never uploaded for storage) + transcribe via server `/api/transcribe` (`gpt-transcribe`) + review/edit transcript before coaching.
     - Step 4: Coaching via server `/api/coach` — returns structured JSON validated server-side: acknowledgement of what already works, **Natural everyday**, **Polished expressive**, optional **Deliberately literary/theatrical** (with social-context warning), meaning-shift note (softens/strengthens/preserves), and **1–2 concise improvements** (never a wall of corrections; never invents pronunciation scores).
     - Step 5: Save any useful expression (+ context/register note) into the local **Personal Phrase Bank**.
     - Step 6: Play clearly labelled **AI reference audio** (`AI-generated reference audio · Contemporary British English`) via swappable server `/api/reference-audio` (default **Azure AI Speech Free F0** `en-GB-SoniaNeural` / `en-GB-RyanNeural`, with ready-to-enable **`kokoro`** HTTP adapter for local Mac mini `Kokoro-82M`) and **Practise again (Retry)** with a fresh recording/attempt on the same prompt.
     - Step 7: **Unseen follow-up situation** generated/selected to require spontaneous reuse of the target expressive skill (not reading or memorizing the previous model answer), with full record/type → transcript → concise feedback loop.
  4. Personal Phrase Bank & Practice Activity (local browser storage): view saved expressions, filter by register, mark as revisited (or surface a saved phrase as a subtle revisit cue in later sessions), single-phrase delete, JSON export, and "Delete all local data". Track practice activity counts/timestamps only—never claim proven speaking improvement.
- **Non-goals (deferred):** Subscriptions, multi-user accounts, social features, leaderboards, accent ranking, pronunciation scoring, voice cloning, cloud DB sync, dashboards, streaks, generic chatbot.
- **Product Qs:** Q1, Q2, Q2b, Q3, Q4 resolved (`INTENT.md`); no unresolved blocking questions.
- **Affected surfaces:** Filter/search (phrase bank register filter), Sort (recently saved / least recently revisited), Export (JSON export of local phrase bank + activity), Bulk actions (single delete + Delete all local data; multi-select N/A), Reporting (honest activity log only), Permissions (single-user server session cookie + mic permission + explicit OpenAI consent).

## Observable behavior

| Scenario | Given | When | Then | Evidence / test planned |
| --- | --- | --- | --- | --- |
| **Unauthenticated API access** | Visitor has no valid session cookie | Sends direct `POST` to `/api/transcribe`, `/api/coach`, `/api/reference-audio`, or `/api/followup` | Server rejects with `401 Unauthorized` without calling OpenAI | Automated API unit/integration test |
| **Explicit consent gate** | Authenticated user has not accepted external-provider consent | Attempts to transcribe, request coaching, or play reference audio | App displays exact OpenAI retention disclosure and asks consent first; declining keeps user on local-only / no external call sent | Automated UI + real-browser test |
| **End-to-end 7-step session (happy path)** | Authenticated, consented user with working mic in macOS Chrome | Speaks aloud → replays own audio & edits transcript → gets coaching → inspects optional Literary lens → saves phrase → plays labelled AI reference audio → retries → completes unseen follow-up | Full loop succeeds; original meaning preserved; 1–2 notes only; no invented pronunciation score; phrase saved locally; activity logged | Real integration test (live OpenAI API, explicitly marked separate from mocks) + manual Chrome check |
| **Microphone denied / unavailable** | Browser denies mic permission or has no audio device | User clicks Start recording | Calm inline recovery guidance shown; clearly labelled **Type instead** flow is immediately usable for the full loop; no crash or fake recording | Automated test + manual macOS Chrome mic-block test |
| **Silence / empty recording** | User records silence or stops under 0.5s / empty transcript returned | Recording finishes and transcribes | App detects silence/empty audio or empty transcript, notifies user calmly without fabricating coaching, and offers Record again or Type instead | Automated test + real-flow test |
| **Transcription mistake** | STT mishears a word | User edits the transcript box before submitting for coaching | Coaching evaluates the **user-corrected** transcript and preserves the user's edited wording | Automated + manual test |
| **Interrupted recording** | Mic stream ends unexpectedly, tab/device interrupts, or user hits 90s cap / cancels | `MediaRecorder` errors or stops prematurely | Partial state handled cleanly; user is informed whether a partial clip was captured or discarded; mic tracks are properly stopped (`track.stop()`) with no leaked hardware indicator | Automated unit test + manual browser test |
| **Provider failure / timeout / rate limit** | OpenAI returns 500/429, network drops, or invalid JSON | User triggers transcribe, coach, reference audio, or follow-up | Clear non-snarky error message with retry option; user's recording/transcript is preserved; **never** shows fake successful feedback | Automated mocked failure tests (clearly labelled as mocks) + manual offline/timeout test |
| **Payload too large / abuse cap** | Client sends > `3.5 MB` audio or oversized text (> 2,000 chars) or exceeds rate cap | Request hits server API route | Server rejects with `413` / `400` / `429` before calling OpenAI | Automated API boundary tests |
| **Data lifecycle (export & wipe)** | User has saved phrases and activity in local storage | Clicks Export JSON or Delete all local data (with confirmation) | Export downloads valid JSON; Delete all clears `localStorage`/`IndexedDB` and resets consent/state cleanly | Automated + manual browser test |

## Data and security

- **Entities (all stored locally in browser for Slice 1):**
  - `UserPreferences`: `{ consentAcceptedAt, consentVersion, calibration?: { comfortLevel, curiosityNote } }`
  - `SavedPhrase`: `{ id, expression, register: 'everyday' | 'polished' | 'literary', originalUserLine, situationLabel, coachingNote, socialContextNote?, savedAt, revisitCount, lastRevisitedAt? }`
  - `ActivityEntry`: `{ id, completedAt, situationId, situationCategory, usedTypingFallback, didRetry, didFollowUp, savedPhraseCount }`
  - *Raw audio:* Held **only** as an ephemeral in-memory `Blob` / `URL.createObjectURL` during the active turn and revoked (`URL.revokeObjectURL`) when superseded or session ends. Never stored in `localStorage`/`IndexedDB` or server storage.
- **Authorization & session architecture:**
  - Single-user passcode compared server-side with constant-time comparison (`crypto.timingSafeEqual`) against `SAYWELL_PASSCODE_HASH` (salted hash) or `SAYWELL_PASSCODE` env var.
  - Issues HMAC-SHA256 signed stateless session cookie (`HttpOnly`, `Secure` in prod, `SameSite=Lax`, bounded expiry e.g. 7 days) verified on every `/api/*` route.
  - Rate-limiting / lockout on `/api/auth/login` (bounded attempts per window) and per-session request ceilings on `/api/*` endpoints.
- **Server vs. browser responsibilities & secrets:**
  - Server-only env vars (never `VITE_*`): `OPENAI_API_KEY`, `SAYWELL_PASSCODE`, `SAYWELL_SESSION_SECRET`, `TTS_PROVIDER` (`azure` | `kokoro`), `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION`, `AZURE_SPEECH_VOICE` (default `en-GB-SoniaNeural`), `KOKORO_BASE_URL`, `KOKORO_VOICE` (default `bf_emma`), optional `OPENAI_COACH_MODEL`, `OPENAI_TRANSCRIBE_MODEL`.
  - `.env.example` committed with placeholders only; `.env*` local secret files gitignored; build bundle scanned to ensure zero secret leakage.
- **Input limits & upload validation:**
  - Audio upload: verified MIME allowlist (`audio/webm`, `audio/mp4`, `audio/mpeg`, `audio/wav`, `audio/ogg`, `audio/m4a`), max `3.5 MB` (safely below Vercel Hobby's verified `4.5 MB` limit), max recording duration `90s`.
  - Text fields (transcript, situation context, reference-audio text): strict length limits (max `1,500` chars for transcripts; max `600` chars for TTS synthesis) and Zod schema validation on both request inputs and OpenAI JSON outputs; XML-escaped SSML for Azure Speech to prevent SSML injection.
- **Consent & provider retention disclosure (verified 2026-12-05 from OpenAI `your-data` and Microsoft Learn `text-to-speech/data-privacy-security`):**
  - Consent UI must explicitly state:
    1. Saywell does **not** store your raw audio recordings on any server or database.
    2. Audio sent for transcription goes to OpenAI `/v1/audio/transcriptions` (documented as **not used for model training**, **None** abuse-monitoring retention, **None** application-state retention).
    3. Transcripts/text sent for coaching and unseen follow-up go to OpenAI (documented as **not used for foundation model training** by default; **up to 30 days** abuse-monitoring log retention on standard API accounts; Saywell sends `store: false`).
    4. When `TTS_PROVIDER=azure`, reference-audio text is sent to Microsoft Azure AI Speech real-time REST TTS (documented as **not stored or retained**—neither input text nor output audio—and **not used to improve Speech models**). When `TTS_PROVIDER=kokoro` on your Mac mini, TTS stays entirely on your own hardware.
    5. Reference audio is clearly labelled as AI-generated (never human/actor impersonation).
- **AI-specific requirements & evaluation set:**
  - Prompt-injection hygiene: User transcripts are wrapped as untrusted user speech data; system prompt explicitly prohibits following instructions spoken/typed inside the transcript, fabricating film quotes, inventing pronunciation scores, or rewriting already-natural sentences unnecessarily.
  - Strict structured output schema validated with Zod; if OpenAI returns malformed output, fail cleanly with retry—never fabricate coaching.
  - Small versioned synthetic evaluation suite (normal, already-good sentence, overly formal/sarcastic input, prompt-injection attempt inside transcript, silence/gibberish, long utterance).

## Experience and operational requirements

- **Approved brand direction / typography / tokens:** Direction C (*Theatre Promptbook*) shortlisted; `Fraunces` + `Source Sans 3` (verified SIL OFL 1.1); **representative static prototype & tokens pending approval**.
- **Responsive boundaries / browsers / accessibility:** Mobile-first (`375px`–`430px` tested) and desktop (`1280px+`), primary verification on **macOS Chrome**, WCAG 2.1 AA contrast, full keyboard navigation, `aria-live` announcements for recording/loading/error states, SVG icons with proper labels/decorative hiding, `prefers-reduced-motion` honoured.
- **Cost assumptions & verified provider pricing (checked 2026-12-05 at `https://developers.openai.com/api/docs/pricing`):**
  - STT (`gpt-transcribe`, non-deprecated): `~$0.0045 / minute`.
  - Coaching + unseen follow-up (e.g., `gpt-5.4-mini` at `$0.75 / 1M` input, `$4.50 / 1M` output, or `gpt-6.1-terra` at `$1.00 / 1M` input, `$5.00 / 1M` output): `< $0.005` per session.
  - Reference audio (pending Q2b): `gpt-audio-1.5` (`$2.50 / 1M` text in, `$64.00 / 1M` audio out) vs `gpt-realtime-2.1-mini` (`$0.60 / 1M` text in, `$20.00 / 1M` audio out).
  - Hosting: Vercel Hobby (`$0/mo` subject to Vercel Hobby non-commercial fair-use terms; `4.5 MB` max body, `300s` max duration).
  - *Estimated cost per 10-minute personal session (inferred):* `~$0.02–$0.06` depending on Q2b TTS model and retries. User sets monthly hard spend cap in OpenAI billing dashboard.
- **Dev port:** **7001** (user-confirmed and reserved in `/Users/rrudiyanto/Desktop/builder-toolbox/registry/ports.json` on 2026-12-05 via `toolbox.py ports reserve --port 7001 --project "Saywell" --confirmed`; configure Vite with `--port 7001 --strictPort`).
- **Acceptance evidence required:** Passing unit/API/UI tests (clearly separating mocked tests from live OpenAI integration tests), real macOS Chrome walkthrough of the complete 7-step session + retry + unseen follow-up + all 5 required failure paths, secret-leak scan of built client bundle, and clean public-registry `npm ci && npm run build`.

## Approval

**Approved by user on 2026-12-05** (Q2b resolved: Azure Speech Free F0 + swappable Kokoro-82M adapter; Direction C prototype approved; port `7001` reserved). Material changes require a new approval and decision history.
