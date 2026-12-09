# Saywell — implementation plan

Status: **approved (2026-12-05)** · Spec approval: approved (2026-12-05) · Brand sample approval: approved (2026-12-05) · Updated: 2026-12-05

## Execution contract

- **Repository facts verified by inspection (2026-12-05):** `/Users/rrudiyanto/Desktop/Saywell` contains only the 8 planning documents; no package manager, dependencies, Git repo, or application code exist yet.
- **Install / dev / lint / typecheck / test / build commands:** **unverified** (to be recorded and verified after Slice 0/1 scaffold approval).
- **Task tier / rationale:** **High-risk** (per `docs/workflows/spec-driven.md` — handles personal voice audio, server-side AI provider secrets/spend, and single-user authentication on a hosted HTTPS endpoint). Requires threat/abuse tests, explicit consent & retention disclosure, real integration verification separated from mocks, and human approval at every gate.
- **Relevant toolbox playbooks:** `spec-driven.md`, `brand-process.md`, `design-system.md` (after sample approval), `visual-review.md` (after Slice 1 UI), `stack-selection.md`, `security.md`, `ai-features.md`, `ports.md`, `production-readiness.md`, `git-identity.md` (only if/when Git commit is requested).
- **Dependencies / unresolved blockers:**
  1. Product Q2b [BLOCKING]: Non-deprecated OpenAI reference-audio model (`gpt-audio-1.5` vs `gpt-realtime-2.1-mini`).
  2. Direction C (*Theatre Promptbook*) disposable static prototype approval + design token lock.
  3. Confirmed local dev port (`7001`, `7002`, or `8081`) reserved via `toolbox.py ports reserve --confirmed`.
  4. Explicit approval of `SPEC.md` and `PLAN.md`.
- **Rollback approach:** Before Vercel deployment, rollback is reverting local changes or discarding a disposable prototype. After any future approved deployment, Vercel instant deployment rollback + server-side OpenAI key revocation/disable switch.

## Slices

| ID / outcome | Files / boundaries | Depends on | Acceptance + checks | Risk / rollback | Status / evidence |
| --- | --- | --- | --- | --- | --- |
| **00 — Visual prototype & provider check** | Disposable static `prototype/direction-c.html` (mobile + desktop + mic-denied/provider-failure states) | User permission for prototype | User inspects `prototype/direction-c.html` in macOS Chrome and approves Direction C + typography/tokens (`brand/BRAND.md`) | Low; disposable static file deleted or archived after approval | **verified — approved by user 2026-12-05** |
| **01 — Project scaffold, auth gate & privacy consent** | Vite + React + TS + Vercel API routes (`server/*`, `api/*`), strict port `7001`, `src/styles/tokens.css`, passcode cookie auth + rate limiting, explicit OpenAI & Azure consent UI, curated situations, local export/wipe | Approved `SPEC.md`, `PLAN.md`, `BRAND.md`, confirmed port `7001` | `typecheck`, `lint`, `test` (9/9), `build`, `verify:bundle`, `npm audit` (0 vulns), live `127.0.0.1:7001` smoke (`401` unauth, cookie login -> `200`) | Auth cookie misconfiguration → tested `HttpOnly`/`SameSite=Lax`/tampered/expired/503 fail-closed | **verified — automated + live port 7001 HTTP smoke passed 2026-12-05** (manual Chrome visual check still to run with Slices 02–04) |
| **02 — Core speaking capture, playback & STT (`gpt-transcribe`)** | `src/hooks/useVoiceRecorder.ts`, `src/components/SpeakingStage.tsx`, `server/transcribe.ts`, `api/transcribe.ts`, `tests/server/transcribe.test.ts`, `tests/ui/speaking-stage.test.tsx`, `tests/integration/transcribe.live.test.ts` | Slice 01 | `typecheck`, `lint`, `test` (23 passed mocked + 1 opt-in live OpenAI test skipped by default), `build`, `verify:bundle` — covers mic denied, interrupted recording, silence/empty, >3.5 MB, bad MIME, 503/429/502/504, transcript edit, consent gate | Codec/MIME mismatch across browsers → explicit MIME negotiation (`webm`/`mp4`/`ogg`) + equal-clarity typing fallback | **verified (mocked & build checks passed 2026-12-05; opt-in live OpenAI & real Chrome mic checks pending API key)** |
| **03 — Coaching, labelled reference audio, retry & unseen follow-up** | `server/schemas.ts`, `server/coach.ts`, `server/referenceAudio.ts` (Azure Speech Free F0 + Kokoro-82M adapter), `server/followup.ts`, `api/coach.ts`, `api/reference-audio.ts`, `api/followup.ts`, `src/components/CoachingPanel.tsx`, `src/App.tsx`, `tests/server/coach.test.ts`, `tests/server/referenceAudio.test.ts`, `tests/server/followup.test.ts`, `tests/ui/session-flow.test.tsx`, `tests/integration/coach.live.test.ts` | Slice 02 + Q2b | `typecheck`, `lint`, `test` (47 passed mocked/synthetic eval + 2 opt-in live OpenAI tests skipped by default), `build`, `verify:bundle` — covers 3-register coaching, `store: false`, prompt-injection hygiene, XML/SSML escaping, Azure + Kokoro adapters, Retry Take 2, unseen follow-up, honest error paths | Malformed model JSON, prompt injection, or SSML injection → Zod validation, `<user_spoken_transcript>` tags, pronunciation-score guard, XML escaping | **verified (mocked & build checks passed 2026-12-05; opt-in live OpenAI/Azure & real Chrome check pending keys)** |
| **04 — Personal Phrase Bank, calibration, activity & data controls** | `src/components/PhraseBankDrawer.tsx`, `src/components/PrivacyDataDrawer.tsx`, `src/lib/storage.ts` (`pickRevisitCue`), `src/App.tsx`, `tests/ui/phrase-bank.test.tsx` | Slice 03 | `typecheck`, `lint`, `test` (50 passed mocked/synthetic eval + 2 opt-in live OpenAI tests skipped by default), `build`, `verify:bundle`, `npm audit` (0 vulns), live `127.0.0.1:7001` HTTP smoke (all 4 protected routes `401` unauth, login -> `200`, unconfigured providers -> honest `503`) | Local data loss → JSON export + two-step wipe confirmation | **verified (automated & live HTTP smoke passed 2026-12-05; manual Chrome & live API key walkthrough pending user keys)** |

## Manual verification (before release approval)

- Real end-to-end 7-step session in **macOS Chrome** (390px mobile viewport + 1280px desktop viewport), including retry and unseen follow-up, against real OpenAI API.
- Explicit failure-path walkthrough in macOS Chrome:
  1. Block microphone permission → verify calm guidance + working **Type instead** fallback.
  2. Deliberately introduce/encounter a transcription mistake → edit transcript → verify coaching uses edited text.
  3. Record silence / immediate stop → verify calm silence handling without fake coaching.
  4. Simulate provider failure (offline / forced error) → verify recording/transcript preserved and no fake feedback shown.
  5. Interrupt recording (stop hardware track / hit cap / cancel) → verify clean recovery and mic indicator released.
- Keyboard-only navigation, screen-reader landmarks/`aria-live` state check, and `prefers-reduced-motion` check.
- Unauthenticated direct `curl` check against `/api/*` confirming `401`.
- Evidence & gaps logged honestly in `checks/REVIEW.md` (with secrets/keys redacted).

## Approval and handoff

- **Plan approval:** **Approved by user on 2026-12-05** (proceeding to Slice 01 on strict port `7001`).
- **Current slice / next action:** Awaiting user decision on Q2b (TTS model), authorization for Slice 00 disposable static prototype, and local dev port choice.
- **Checks run / results / unresolved gaps:** Provider docs/pricing/retention, Vercel Hobby limits, font licenses, and candidate port bind checks verified 2026-12-05; no app code written yet.
- **Scope or architecture change requiring approval:** Any switch away from OpenAI, addition of a cloud database, or deployment to Vercel requires explicit user approval.
