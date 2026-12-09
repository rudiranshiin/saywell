# Saywell — intent

Status: **approved (2026-12-05)** · Owner: User · Updated: 2026-12-05

## Why this should exist

- **Primary audience / context of use (user-supplied):** Personal-use, mobile-first web app designed for calm 5–10-minute spoken practice sessions on phone or desktop.
- **Job to accomplish / current alternative (user-supplied):** Help the user bring expressive, witty, rhythmic, natural contemporary British English into everyday spoken conversation—inspired by the charm of *The Personal History of David Copperfield*, without imitating an actor, erasing the user's accent, or speaking Victorian English.
- **Problem evidence:**
  - *User-supplied:* Personal learning goal, core 7-step speaking loop, coaching philosophy, and audio/privacy principles supplied directly by the user on 2026-12-05.
  - *Inferred:* Generic AI chatbots tend to over-correct, rewrite already-good sentences, or push users into passive reading instead of spontaneous speech transfer.
- **Main outcome and how success will be measured (no invented baseline):** Complete real 5–10-minute practice sessions end-to-end (speak aloud → review/edit transcript → receive concise register-aware coaching → listen to clearly labelled AI reference audio → retry → transfer spontaneously to an unseen follow-up situation) and revisit saved expressions from a personal phrase bank. Track practice activity honestly (sessions completed, retries, phrases saved/revisited) **without claiming it proves speaking improvement**.
- **Domain, key content and source/provenance:** Original everyday spoken scenarios (meeting someone, making a request, politely disagreeing, telling a story, expressing appreciation) and original examples only—never invented dialogue presented as film quotations. Clearly distinguish three registers:
  1. Natural everyday speech.
  2. Polished, expressive speech.
  3. Deliberately literary or theatrical speech (optional, always with social context).
- **MVP scope / explicit non-goals (user-supplied):**
  - *In scope (Slice 1):* Complete 7-step learning loop including retry and unseen follow-up situation, personal phrase bank with revisit, optional skippable calibration, explicit external-provider consent, clearly labelled typing fallback, and real failure-path handling (mic denial, transcription mistakes, silence, provider failure, interrupted recording).
  - *Deferred / non-goals:* Subscriptions, social features, leaderboards, accent ranking, invented pronunciation scores, transcript-only pronunciation claims, voice cloning/actor impersonation, large curriculum, dashboards, streaks, generic chatbot.

## Constraints

- **Platform / devices / target browsers / offline needs:**
  - Mobile-first web app, hosted on HTTPS (e.g., Vercel) for phone + desktop use, protected by a single-user passcode/login gate (user-selected 2026-12-05).
  - Primary verified target browser: **macOS Chrome** (user-selected 2026-12-05), with mobile-first responsive layout and MIME-type fallback (`webm`/`mp4`) for mobile browsers.
  - Offline: Saved phrase bank and activity log live in local browser storage (`IndexedDB`/`localStorage`) with JSON export (user-selected 2026-12-05). Live transcription, coaching, and reference audio require network + explicit provider consent; typing fallback works when microphone is unavailable.
- **Languages/scripts / accessibility needs:** Contemporary British English (default); Latin script. Accessible controls, keyboard & touch usability, clear recording states, editable transcripts, verified WCAG contrast, SVG icons (no Unicode/emoji UI symbols), and `prefers-reduced-motion` support.
- **Business country/currency/tax context:** N/A (personal-use non-commercial app; no payments).
- **Data sensitivity / permissions / retention / region:**
  - Voice recordings and spoken transcripts are personal data.
  - Ask explicit consent before sending audio/transcripts to OpenAI.
  - **No persistent raw-audio storage by default** in Saywell (in-memory playback blob discarded after session/refresh; never written to server storage).
  - **Verified OpenAI API retention (checked 2026-12-05 at `https://developers.openai.com/api/docs/guides/your-data`):**
    - Default API inputs/outputs are **not** used to train OpenAI foundation models (requires explicit opt-in; note OpenAI Help Center `10306912` states a limited subset of unmanaged non-ZDR accounts may have content used for safety classifier training/evaluations).
    - `/v1/audio/transcriptions`: Training = No, Abuse monitoring retention = **None**, Application state = **None**.
    - `/v1/chat/completions` & `/v1/realtime`: Training = No, Abuse monitoring retention = **up to 30 days** (ZDR requires prior OpenAI approval), Application state = None (except `/v1/chat/completions` audio output stored 1 hour for multi-turn; prompt caching up to 24h GPU-local).
    - `/v1/responses`: Training = No, Abuse monitoring retention = **up to 30 days**, Application state = **30 days unless `store: false` is explicitly passed** (Saywell MUST pass `store: false`).
- **Budget ceiling / timeline:** Personal-use pay-as-you-go OpenAI API usage + Vercel Hobby hosting (free tier, verified 2026-12-05: `4.5 MB` max request body, `300s` max function duration). Exact monthly spend cap in OpenAI dashboard to be confirmed by user before live API key provisioning.
- **Existing stack, assets, integrations, approved choices:**
  - Public, portable stack only (React + Vite + TypeScript frontend + lightweight serverless/Node API boundary for OpenAI secrets and passcode session auth).
  - Unified OpenAI provider path selected (user-selected 2026-12-05); exact TTS model choice pending due to verified Jan 6, 2027 shutdown of `/v1/audio/speech` models.
- **Design references / anti-references:**
  - *Desired:* Calm, inviting, adult; shortlisted direction **C. Theatre Promptbook** (social Scene Cue header + opt-in Register Lenses).
  - *Anti-references:* Aristocratic imagery, parchment backgrounds, ornate decoration, velvet curtains, Union Jacks, teacups, fake pronunciation-score gauges, red-pen strike-throughs, generic card grids.
- **Brand characteristics / voice / emotional impression:** Encouraging, specific, respectful, witty, grounded. Recognises when the user's original sentence is already good; offers polished alternatives as options rather than corrections; explains social nuance (formal/sarcastic/unnatural) and when a suggestion softens or strengthens meaning. Never jokes during microphone, privacy, or provider errors.

## Product questions and downstream surfaces

Downstream surfaces reviewed (2026-12-05):
- **Filter / Search:** Phrase bank register filter (`Everyday` / `Polished` / `Literary`) and optional keyword search; minimal in Slice 1, expandable later.
- **Sort:** Phrase bank sort by recently saved or least recently revisited (to support revisiting in later sessions).
- **Export:** JSON export of local phrase bank and practice activity included in Slice 1 (user-selected local browser storage + JSON export).
- **Bulk actions:** Single-phrase delete + "Delete all local data" privacy action in Slice 1; multi-select bulk actions N/A for Slice 1.
- **Reporting:** Practice activity counters/history only (sessions, retries, phrases saved/revisited); explicitly no improvement claims, dashboards, or streaks.
- **Permissions:** Single-user passcode/login gate protecting server-side OpenAI API routes; browser microphone permission (`getUserMedia`); explicit in-app OpenAI data-sharing consent gate.

```text
Product Q1: Deployment & access boundary   [BLOCKING]
Change:      Whether Saywell runs only on localhost or on an HTTPS URL reachable from phone + desktop, and how server-side API keys are protected.
Depends on:  Hosting choice, single-user passcode/login auth, and mobile HTTPS requirement for microphone capture.
Ask:         Will you run Saywell locally on your Mac only, or host it on HTTPS for phone use anywhere (with a single-user passcode/login)?
Default:     Hosted HTTPS web app with single-user passcode/login.
Needed by:   before kickoff
Answer:      Hosted on HTTPS (e.g., Vercel) with a single-user passcode/login for phone + desktop use (User, 2026-12-05).
```

```text
Product Q2: External AI & speech providers + audio consent boundary   [BLOCKING]
Change:      Determines which provider handles STT, coaching, and TTS, plus retention disclosures and server-side integration.
Depends on:  Server API routes, explicit consent UI, audio codecs, and cost/retention documentation.
Ask:         Which AI & speech provider path should we verify first?
Default:     Single-provider OpenAI stack.
Needed by:   before kickoff
Answer:      Single-provider OpenAI stack (User, 2026-12-05). Follow-up Q2b raised below because OpenAI's `/v1/audio/speech` models (`tts-1`, `tts-1-hd`, `gpt-4o-mini-tts`) are verified deprecated with shutdown on 2027-01-06.
```

```text
Product Q2b: Reference-audio (TTS) provider — free / Mac mini / cloud options   [BLOCKING]
Change:      Chooses the reference-audio (TTS) provider behind Saywell's swappable `/api/reference-audio` boundary given OpenAI's 2027-01-06 shutdown of `/v1/audio/speech` and the user's interest in a free option + new Apple Silicon Mac mini.
Depends on:  TTS adapter implementation, external-provider privacy disclosure, and whether reference audio runs locally on Mac mini, on a free cloud tier, or via browser `speechSynthesis` until the Mac mini is set up.
Ask:         Which reference-audio path should Slice 1 ship first (all behind a swappable adapter so you can switch to your Mac mini later)?
Default:     Pluggable TTS adapter starting with Azure Speech Free F0 (`0.5M` neural chars/mo) on Vercel + swappable `kokoro` adapter for Mac mini (`Kokoro-82M`, Apache-2.0).
Needed by:   before spec approval
Answer:      Azure Speech Free F0 (`0.5M` always-free neural chars/mo) on Vercel now + swappable `Kokoro-82M` Mac mini adapter ready for later (User, 2026-12-05).
```

```text
Product Q3: Phrase bank & practice activity persistence   [BLOCKING]
Change:      Whether saved phrases, optional calibration, and activity log live in browser storage or a cloud database.
Depends on:  Database dependency, export priority, and backend statelessness.
Ask:         Should Slice 1 store phrase bank & activity locally in the browser (with JSON export) or in a synced cloud database?
Default:     Local browser storage + JSON export.
Needed by:   before spec approval
Answer:      Local browser storage (IndexedDB/localStorage) + JSON export for Slice 1—no cloud database yet (User, 2026-12-05).
```

```text
Product Q4: Target browsers & devices for audio verification   [BLOCKING]
Change:      Defines the browser matrix for firsthand verification of recording codecs, playback, and mic-denial recovery.
Depends on:  MediaRecorder MIME fallback and browser acceptance checks.
Ask:         Which target browsers will you primarily practise on?
Default:     macOS Chrome.
Needed by:   before spec approval
Answer:      macOS Chrome selected as primary target browser (User, 2026-12-05). Mobile-first responsive layout and MIME fallback (`audio/webm` + `audio/mp4`) retained for phone use when hosted.
```

```text
Product Q5: Working name & optional calibration entry   [non-blocking]
Change:      Confirms product name "Saywell" and keeps optional calibration skippable rather than gating Session 1.
Depends on:  Copy, wordmark, and first-run flow.
Default:     Working name "Saywell"; Slice 1 opens straight to a session with an optional, skippable calibration control.
Needed by:   before spec approval
Answer:      pending (using reversible default unless user overrides)
```

```text
Product Q6: Phrase bank export & data deletion   [non-blocking]
Change:      Provides single-phrase delete, "Delete all local data", and JSON export in Slice 1.
Depends on:  Phrase bank UI and local storage layer.
Default:     Included in Slice 1 (aligns with Q3 local browser storage + JSON export).
Needed by:   before merge
Answer:      Covered by Q3 choice (JSON export selected 2026-12-05); single-phrase delete + "Delete all local data" included by default.
```

## Decisions needed next

- **Brand exploration / representative sample:** Approve the Direction C (*Theatre Promptbook*) screen composition contract in `brand/BRAND.md` and authorize creating a small disposable static HTML/CSS prototype (mobile + desktop + mic-denied / provider-failure state).
- **Architecture/provider questions:** Resolve Product Q2b (non-deprecated OpenAI reference-audio path) and choose a local dev port from verified unreserved candidates (`7001`, `7002`, `8081`).
- **Evidence to collect / highest-risk hypothesis:** Verify natural contemporary British English delivery and non-ad-libbing adherence of the chosen OpenAI reference-audio model in a real API test before claiming audio quality.
- **Approval:** **Approved by user on 2026-12-05** (Q1, Q2, Q2b, Q3, Q4 resolved; Direction C prototype and `SPEC.md`/`PLAN.md` approved; port `7001` reserved).
