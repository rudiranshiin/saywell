# Saywell — review and release evidence

Status: **not reviewed / not approved for release** · Date/environment/commit or artifact: pending (planning stage only, 2026-12-05)

Read `/Users/rrudiyanto/Desktop/builder-toolbox/docs/engineering/production-readiness.md` and `docs/engineering/security.md` before release checks. Each applicable item needs actual evidence; N/A needs a reason and owner agreement.

| Gate | Required evidence | Result / artifact | Owner / unresolved blocker |
| --- | --- | --- | --- |
| Product questions / acceptance criteria | Answered blockers, real scenario checks | partial (Q1, Q2, Q3, Q4 answered 2026-12-05) | **Blocker:** Q2b (non-deprecated OpenAI TTS model) |
| Identity / responsive UX | Approved brand/sample; mobile/desktop states | Direction C shortlisted 2026-12-05 | **Blocker:** Static prototype & sample approval pending |
| Accessibility | Scoped automated + keyboard/assistive/manual checks | pending | Pending Slice 1+ |
| Functional / regression | Actual commands/output and real-flow results (mocks vs real integration separated) | pending | Pending Slice 1+ |
| Auth / authorization / data isolation | Unauthenticated `401` and session-cookie tamper tests | pending | Pending Slice 1+ |
| Secrets / abuse / data lifecycle | Bundle secret scan, payload/rate caps, consent gate, zero server audio retention, JSON export & wipe | pending | Pending Slice 1+ |
| AI as applicable | Structured output validation, prompt-injection evals, "already good" preservation, safe failure (no fake feedback), spend cap | pending | Pending Slice 3+ |
| Build / hosting / performance | Public clean install/build (`npm ci`), Vercel target smoke, font/bundle budgets | pending | Pending Slice 1+ |
| Operations | Error logs/owner, disable switch / key rotation, rollback check | pending | Pending deployment approval |
| Provider terms / cost / eligibility | Dated primary evidence and budget approval | **Verified 2026-12-05** (OpenAI docs/pricing/deprecations/data controls & Vercel Hobby limits) | Confirm OpenAI monthly spend cap & Q2b TTS model |

## Findings

- **Verified (2026-12-05):**
  - OpenAI Speech-to-Text (`https://developers.openai.com/api/docs/guides/speech-to-text`, `https://developers.openai.com/api/docs/guides/transcription`): `gpt-transcribe` is the current recommended file-transcription model (`~$0.0045/min`, up to `25 MB`, accepts `flac/mp3/mp4/mpeg/mpga/m4a/ogg/wav/webm`). `whisper-1`, `gpt-4o-transcribe`, and `gpt-4o-mini-transcribe` are deprecated (shutdown `2027-02-26`).
  - OpenAI Text-to-Speech (`https://developers.openai.com/api/docs/guides/text-to-speech`, `https://developers.openai.com/api/docs/deprecations.md`): `tts-1`, `tts-1-hd`, and `gpt-4o-mini-tts` on `/v1/audio/speech` are **deprecated and shut down on `2027-01-06`**. Non-deprecated OpenAI audio-output options are `gpt-realtime-2.1-mini` (Realtime API, `$20/1M` audio output) and `gpt-audio-1.5` (Chat Completions HTTP API, `$64/1M` audio output). OpenAI usage policy requires clear disclosure that TTS audio is AI-generated.
  - OpenAI Data Controls (`https://developers.openai.com/api/docs/guides/your-data`, OpenAI Help Center `10306912`): API inputs are not used to train foundation models by default; `/v1/audio/transcriptions` has **None** abuse-monitoring retention and **None** application-state retention; `/v1/chat/completions`, `/v1/responses`, and `/v1/realtime` retain abuse-monitoring logs up to **30 days** unless approved for ZDR; `/v1/responses` retains application state for 30 days unless `store: false` is passed.
  - Vercel Functions (`https://vercel.com/docs/functions/limitations`): Hobby plan allows up to `300s` duration and `4.5 MB` max request body (Saywell must cap audio uploads below `4.5 MB`, e.g., `3.5 MB` / `90s`).
  - Font licenses: `Fraunces` and `Source Sans 3` are published under **SIL Open Font License 1.1** (Google Fonts & Fontsource).
  - Free & self-hosted TTS options verified 2026-12-05:
    - **Mac mini local (Apple Silicon):** `Kokoro-82M` (`mlx-community/Kokoro-82M-bf16` / `gabrimatic/kokoro-mlx`) — weights **Apache-2.0**, `kokoro-mlx` code **MIT**, 8 British English voices (`lang_code='b'`: `bf_emma` grade B-, `bf_isabella`, `bf_alice`, `bf_lily`, `bm_george`, `bm_fable`, `bm_daniel`, `bm_lewis`), `$0`/request, 100% local privacy.
    - **Azure AI Speech Free (`F0`)** (`https://azure.microsoft.com/en-us/pricing/details/speech/` & `/free-services`): **0.5 million neural characters/month always-free** (`en-GB` neural voices), hard free tier cap.
    - **Google Cloud Text-to-Speech** (`https://cloud.google.com/text-to-speech/pricing`): **1 million free characters/month** for Chirp 3: HD & Neural2 voices (`4M/mo` for WaveNet/Standard); requires billing account enabled and budget/quota cap.
  - Local port reservation (`toolbox.py ports reserve --port 7001 --project "Saywell" --confirmed`, 2026-12-05): **Port `7001` reserved** in `/Users/rrudiyanto/Desktop/builder-toolbox/registry/ports.json` after checking `127.0.0.1, ::1` (point-in-time check only).
  - Disposable visual prototype created at `prototype/direction-c.html` on 2026-12-05 (not yet browser-tested or user-approved).
- **Inferred:** Per-session API cost estimated at `~$0.02–$0.06` depending on TTS model and retries (must measure with real API responses).
  - **Slice 01 verification (2026-12-05, Node v26.14.0, npm 11.21.3):**
    - `npm install --userconfig /dev/null --registry https://registry.npmjs.org/`: public npm registry only (`.npmrc` pinned to `https://registry.npmjs.org/`); `npm audit`: **0 vulnerabilities** (upgraded `zod@^4.6.7`, `vitest@^5.1.2`).
    - `npm run typecheck` (`tsc --noEmit`): passed.
    - `npm run lint` (`eslint .`): passed.
    - `npm test` (`vitest run`): 2 files, 9/9 tests passed (7 server auth/rate-limit/cookie/503/401 tests + 2 UI unlock/consent/local-only/calibration/wipe tests — **note:** UI tests use mocked `fetch`, not live browser Chrome).
    - `npm run build` (`vite build`): passed (`dist/assets/index-*.js` 77.23 kB gzip, self-hosted SIL OFL 1.1 `Fraunces` & `Source Sans 3`).
    - `npm run verify:bundle`: passed — zero server secret tokens in `dist/` and zero `hubteam.com` URLs in `package-lock.json`.
    - Live local HTTP smoke test on `http://127.0.0.1:7001`: `GET /api/health` -> `200`, `POST /api/transcribe` unauthenticated -> `401`, `POST /api/auth/login` -> `200` + cookie -> `GET /api/auth/session` -> `{"authenticated":true,"authConfigured":true}`.
  - **Slice 02 verification (2026-12-05, Node v26.14.0):**
    - `npm run typecheck`, `npm run lint`, `npm run build`, `npm run verify:bundle`: all passed.
    - `npm test` (`vitest run`): **23 passed, 1 skipped** (explicitly distinguishing mocked tests from live integration):
      - `tests/server/transcribe.test.ts` (*mocked OpenAI `fetch`* — 9/9 passed): `401` unauth, `503` missing key, `415` unsupported MIME, `400` tiny/empty clip, `413` >3.5 MB before calling OpenAI, `gpt-transcribe` + `language=en` happy path, empty/silence transcript (`isEmpty: true`), and `502`/`429`/`504` upstream errors.
      - `tests/ui/speaking-stage.test.tsx` (*mocked `MediaRecorder`/`getUserMedia`/`fetch`* — 5/5 passed): mic denial (`NotAllowedError`) -> Chrome guidance + clearly labelled `Typing fallback`, interrupted recording (`track.onended`) -> stops mic tracks cleanly, empty/silence transcript -> calm notice without invented words, provider failure -> audio preserved + retry + user transcript correction preserved, local-only mode -> blocks `/api/transcribe`.
      - `tests/integration/transcribe.live.test.ts` (**REAL OpenAI integration test**, skipped unless `RUN_LIVE_INTEGRATION=1` + `OPENAI_API_KEY` set).
  - **Slice 03 verification (2026-12-05, Node v26.14.0):**
    - `npm run typecheck`, `npm run lint`, `npm run build`, `npm run verify:bundle`: all passed.
    - `npm test` (`vitest run`): **47 passed, 2 skipped** (mocked/synthetic tests clearly separated from opt-in live tests):
      - `tests/server/coach.test.ts` (*mocked OpenAI `fetch` + 5 synthetic eval fixtures* — 12/12 passed): `401` unauth, `503` missing key, `400` >1500 chars, `store: false`, `<user_spoken_transcript>` prompt-injection hygiene, server-stamped language-only disclaimer, `502` on malformed JSON or snuck-in pronunciation score claim, `429`/`504` upstream failures.
      - `tests/server/referenceAudio.test.ts` (*mocked Azure Free F0 & Kokoro `fetch`* — 7/7 passed): XML/SSML escaping, `401` unauth, `400` disallowed voice, `503` missing Azure credentials, Azure REST SSML MP3 + transparency headers (`X-Saywell-Audio-Source: ai-generated-reference-audio`), Kokoro-82M swap adapter (`bf_emma`/`bm_george`), and `429` quota mapping.
      - `tests/server/followup.test.ts` (*mocked OpenAI `fetch`* — 3/3 passed): `401` unauth, `store: false` + validated `followup-*` payload, `502` malformed JSON.
      - `tests/ui/session-flow.test.tsx` (*mocked API `fetch`* — 2/2 passed): full 7-step UI walkthrough (turn → 3-register lenses incl. opt-in Literary caution → save phrase → AI reference audio → Retry Take 2 → Unseen follow-up → honest activity log) + coaching failure preserves transcript with zero fake feedback.
      - `tests/integration/coach.live.test.ts` (**REAL OpenAI integration test**, skipped unless `RUN_LIVE_INTEGRATION=1` + `OPENAI_API_KEY` set).
  - **Slice 04 & end-to-end MVP verification (2026-12-05, Node v26.14.0):**
    - `npm run typecheck`, `npm run lint`, `npm run build`, `npm run verify:bundle` (zero secrets in `dist/`, zero private registry URLs in `package-lock.json`), `npm audit --userconfig /dev/null --registry https://registry.npmjs.org/` (**0 vulnerabilities**): all passed.
    - `npm test` (`vitest run`): **50 passed, 2 skipped** (mocked/synthetic eval suites explicitly separated from opt-in real OpenAI tests):
      - `tests/ui/phrase-bank.test.tsx` (3/3 passed): subtle revisit cue in Scene Cue rail (picks least-recently-revisited phrase & increments count), register filter (`All`/`Polished`/`Everyday`/`Literary`), sort (`Newest`/`Least recently revisited`), single-phrase delete, honest activity history log, JSON export validation, and two-step local wipe resetting phrases, activity, calibration, and consent gate.
    - Live local server HTTP smoke check on `http://127.0.0.1:7001`: `GET /` (`200`), `GET /api/health` (`200`), unauthenticated `POST` to `/api/transcribe`, `/api/coach`, `/api/reference-audio`, `/api/followup` (all `401`), cookie login (`200`), authenticated `/api/coach` & `/api/reference-audio` without API keys (`503`, never fake `200`).
- **Unverified / remaining before release approval (requires user's local keys & Chrome session):**
  1. Real OpenAI integration tests (`RUN_LIVE_INTEGRATION=1 OPENAI_API_KEY=... npm test`) — executes `tests/integration/transcribe.live.test.ts` and `tests/integration/coach.live.test.ts` against live OpenAI API.
  2. Real Azure AI Speech Free `F0` audio playback test (with `AZURE_SPEECH_KEY` & `AZURE_SPEECH_REGION` in `.env.local`).
  3. Manual **macOS Chrome** walkthrough at `http://127.0.0.1:7001` (`390px` mobile & `1280px` desktop viewports): full 7-step spoken session + retry + unseen follow-up + all 5 failure paths (mic blocked, edited transcript, silence, simulated provider failure, interrupted recording) + keyboard-only navigation & zoom check.

## Visual review, when UI changes

Status: **pending** (no UI prototype or app code built yet).

- Changed screen/flow, approved task/composition and existing brand decisions to preserve: Direction C (*Theatre Promptbook*) — pending prototype approval.
- Artifact/revision/date/environment; route and relevant content/state: pending
- Viewport/zoom/browser, input and motion conditions; emulated or physical device: pending (target: macOS Chrome 390px + 1280px)
- Safe screenshot/recording location, actual runtime checks, and evidence/access gaps: pending
- Reviewer: pending
- First reading of the task/action; comparison with the approved intent and constraints: pending

| Kind | Finding + evidence/frame or check | Task impact / priority rationale | Proposed action / owner / status |
| --- | --- | --- | --- |
| Not tested | No UI built yet | Pending Slice 00 prototype approval | Awaiting user approval |

## Release decision

- Decision: **pending — do not deploy**
- Human approver / date / evidence: pending
- Blocking questions copied to ticket/PR under **Product questions**: Q2b
- Rollout / rollback triggers, command, owner: pending
- Post-release smoke/telemetry and follow-up: pending
