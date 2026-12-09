# Saywell — agent instructions

## Read first

This is a planning and engineering record for Saywell, a personal-use mobile-first web app for practising natural, expressive, contemporary British English. Do not treat templates or drafts as approval to implement, commit, or deploy.

- Toolbox version: 0.10.0
- Created: 2026-12-05
- Toolbox source: `/Users/rrudiyanto/Desktop/builder-toolbox` (read-only guidance; never modify the toolbox for target-app work)
- Canonical port-registry **file**: `/Users/rrudiyanto/Desktop/builder-toolbox/registry/ports.json` (confirm port selection before reserving or starting any server; copies do not synchronize)
- Local changes from toolbox: Initialized the 8 planning documents directly into existing empty `/Users/rrudiyanto/Desktop/Saywell` with explicit user approval on 2026-12-05 (because `toolbox.py init` refuses an existing directory).
- Product/brand/release approver: User (project owner)
- Project ownership: **confirm before any commit/push** — personal project (do not infer from active GitHub login)
- Git author/committer email and GitHub account: **pending owner confirmation** — verify before any authorized Git operation per `docs/workflows/git-identity.md`
- Confirmed dev port: **7001** (user-confirmed and reserved in `/Users/rrudiyanto/Desktop/builder-toolbox/registry/ports.json` on 2026-12-05 via `toolbox.py ports reserve --port 7001 --project "Saywell" --confirmed`; bind-checked `127.0.0.1, ::1` at reservation time only). Configure Vite with `--port 7001 --strictPort`. Never use FrenchLoop's reserved port `6001` or silently fall back to another port.
- Actual install/dev/lint/typecheck/test/build commands (**verified 2026-12-05 on Node v26.14.0 / npm 11.21.3**):
  - Install (public registry enforced via `.npmrc` + `--userconfig /dev/null`): `npm install --userconfig /dev/null --registry https://registry.npmjs.org/`
  - Dev (strict port `7001`): `npm run dev`
  - Typecheck: `npm run typecheck` (`tsc --noEmit`)
  - Lint: `npm run lint` (`eslint .`)
  - Test: `npm test` (`vitest run`)
  - Build: `npm run build` (`tsc --noEmit && vite build`)
  - Bundle & lockfile security scan: `npm run verify:bundle` (`node scripts/check-bundle-secrets.mjs`)

## Rules

1. Read `INTENT.md`, the relevant `SPEC.md` section, and the active slice in `PLAN.md`; load toolbox playbooks only as needed. No implementation before relevant approvals. Plan changes require updated approval.
2. Label consequential claims **verified** (cite actual source/runtime payload/test) or **inferred**. Fixtures do not establish real payload shape. Inspect subagent evidence and reconcile contradictions. Ask early for a real payload/repro when available. Redact sensitive data.
3. Before feature work, review filter/search, sort, export, bulk actions, reporting, and permissions. Raise labeled Product Qs with change, dependency, ask, default and needed-by. Put blockers in ticket/PR; dependent decisions and merge wait for answers. Agents cannot self-approve.
4. Choose brand, palette and typography for this app; no universal font/layout. Use approved tokens and stable components. Mobile-first, accessible states/contrast, keyboard/touch support, SVG icons (not Unicode/emoji UI icons), and reduced-motion support.
5. Use only public dependencies/registries/assets; no HubSpot/hubteam/private corporate tooling. Check licenses and target-host compatibility. Add providers only for proven needs; verify current terms/eligibility/cost and get approval before spend/provisioning.
6. Keep secrets out of browser bundles, prompts, logs and Git. Enforce server-side ownership/tenant/role checks, least privilege and tested isolation. Follow the relevant security and AI playbooks. Don't change auth/permissions/data lifecycle casually.
7. Work in small verified slices. No unrelated rewrites, blind whole-app regeneration, auto-commit, deployment, account creation or paid service use. Get user approval for destructive operations and changed scope, cost or architecture.
8. Report what was actually checked with commands, environment, results and limitations. Never claim production-ready/security/accessibility from checkboxes. Keep unresolved blockers visible in `checks/REVIEW.md`.
9. Record material choices in `decisions/` and reusable lessons in `learnings/`. Do not silently rewrite prior user decisions. No automatic toolbox upgrades.
10. Before any approved commit/push, establish this project's ownership and owner-approved commit emails/GitHub account from applicable user/repository instructions; ask if unclear. Verify effective `git var GIT_AUTHOR_IDENT`, `git var GIT_COMMITTER_IDENT`, `gh api --hostname github.com user --jq .login`, environment overrides, and the Git credential helper/SSH identity separately. Correct email only with repository-local configuration; never change global email settings. Switch GitHub accounts only when needed for the authorized operation and using the confirmed account. Stop on a mismatch; don't silently rewrite/amend commits, replace third-party authors, change credential helpers, or force-push.

## Context packet for the next session

- Current objective / approved slice: **Slices 01–04 complete & verified (automated + live `127.0.0.1:7001` HTTP smoke)** — full Saywell MVP built (passcode auth, privacy consent, voice capture/playback + typing fallback + `gpt-transcribe`, 3-register coaching with `store: false` and Zod validation, swappable Azure Speech Free F0 / Kokoro-82M AI reference audio, Retry Take 2, unseen follow-up transfer, Personal Phrase Bank with register filter/sort/revisit cues/single delete, and honest local activity log + JSON export/wipe). Pending user's `.env.local` keys for opt-in `RUN_LIVE_INTEGRATION=1` OpenAI/Azure run and manual macOS Chrome walkthrough.
- Approved decisions and evidence links:
  - Planning docs, Q1–Q4 + Q2b (Azure Speech Free F0 + swappable Kokoro-82M Mac mini adapter), Direction C prototype (`prototype/direction-c.html`), `SPEC.md`, and `PLAN.md` approved by user on 2026-12-05.
  - Local dev port `7001` reserved in `/Users/rrudiyanto/Desktop/builder-toolbox/registry/ports.json` (2026-12-05).
- Open questions / blockers: None blocking Slice 02; live OpenAI API integration test in Slice 02 will require `OPENAI_API_KEY` in `.env.local` (never committed).
- Relevant files / actual runtime findings: `server/auth.ts`, `server/handlers.ts`, `api/*.ts`, `src/styles/tokens.css`, `src/App.tsx`, `tests/server/auth.test.ts`, `tests/ui/app.test.tsx`, `scripts/check-bundle-secrets.mjs`.
- Checks run / results / unverified areas:
  - **Verified (2026-12-05):** `npm run typecheck`, `npm run lint`, `npm test` (9/9 passed), `npm run build`, `npm run verify:bundle` (0 secrets / 0 private registry URLs), `npm audit` (0 vulnerabilities), and live HTTP smoke test on `127.0.0.1:7001` (`200 /api/health`, `401 /api/transcribe`, login cookie -> `authenticated: true`).
  - **Unverified:** Real macOS Chrome manual visual/keyboard/zoom walkthrough of Slice 01; live OpenAI & Azure API calls (Slice 02–03).
- Next action / stop conditions / remaining budget: Proceed to Slice 02 once user confirms (or review Slice 01 locally first on port `7001`).
