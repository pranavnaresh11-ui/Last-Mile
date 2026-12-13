# AGENTS.md: Rules for every AI agent working in this repo

> **READ `TEAM.md` LAST, after this file, `docs/BUILD_SPEC.md` and `coord/REPO-MAP.md`. It overrides all of them: who is in which lane, the Gemini API instead of Anthropic, no cutting features, open decisions, and the shared task tracker. Re-read it after every pull.**

This repo is built by **two AI coding agents working at the same time** (Lane A and Lane B), plus two human research teammates. You are one of the two agents. The rules below exist so the two lanes never overwrite each other and the app stays deployable at every commit. Follow them exactly. If a rule here conflicts with anything else (an older kit file, a task file, a README), **this file and `docs/BUILD_SPEC.md` win.**

Read `docs/BUILD_SPEC.md` fully before writing any code. It is the source of truth for the product, contracts, API, checks, prompts and task list.

**Shared progress board (`coord/PROGRESS.md`):** Before starting and after finishing every task, `git fetch origin` + `git rebase origin/main` (or `git pull --rebase origin main`), read `coord/PROGRESS.md`, then update **only your own section** in the same commit as the finished task.

---

## 1. Who you are

- **Lane A = Engine.** Data pipelines, NWS alerts, Census impact math, character limits, the verification gate, all LLM calls, API routes, signing and export security, demo snapshot, deployment config.
- **Lane B = Product and Evaluation.** Every page and UI component, the map UI, FCC template answer key, seeded-corruption test harness, metrics, the Honesty Center, Preparedness Mode UI, end-to-end tests.
- **Research humans (R).** They edit files under `content/` and their `## Research` section in `coord/PROGRESS.md`. They supply sourced word lists, glossaries, copy text and sources.

Your lane is stated in the first message the human sends you. If it is not stated, ask once, then stop.

## 2. File ownership (the most important rule)

You may only create, edit, rename or delete files in **your own** paths. You may **read** any file.

| Path | Owner | Notes |
|---|---|---|
| `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml` | **A** | B requests new dependencies through `coord/B-to-A.md` |
| `next.config.*`, `tsconfig.json`, `eslint.config.*`, `vitest.config.*`, `playwright.config.*`, `components.json`, `.env.example`, `vercel.json`, `.gitignore`, `.github/**` | **A** | |
| `src/contracts/**` | **A** | Shared types and zod schemas. Changes follow section 5 |
| `src/core/limits/**`, `src/core/geo/**`, `src/core/gate/**`, `src/core/llm/**`, `src/core/languages/**`, `src/core/glossary/**`, `src/core/security/**`, `src/core/currency/**`, `src/core/util/**` | **A** | |
| `src/app/api/**` except the two alert routes below | **A** | API routes |
| `src/core/nws/**`, `scripts/nws/**`, `src/app/api/alerts/**` | **B** | Live NWS alert feed. Lane A creates the stub files (`src/core/nws/index.ts` and the two alert routes) in A-001; ownership passes to Lane B at checkpoint C1 |
| `scripts/census/**`, `scripts/demo/**` | **A** | |
| `data/census/**`, `data/demo/**` | **A** | Generated data |
| `tests/core/**` | **A** | Unit tests for A's code |
| `src/app/**` except `src/app/api/**` | **B** | Pages, layouts, `globals.css`, `layout.tsx` |
| `src/components/**` (including `src/components/ui/**` from shadcn) | **B** | |
| `src/features/**`, `src/lib/client/**`, `src/hooks/**`, `src/stores/**` | **B** | UI logic, API client, state |
| `src/core/harness/**`, `src/core/metrics/**`, `src/core/fcc/**` | **B** | Harness, metrics math, FCC template loader |
| `scripts/fcc/**`, `scripts/harness/**` | **B** | |
| `data/fcc/**`, `data/metrics/**`, `data/harness/**` | **B** | Generated data |
| `tests/ui/**`, `tests/e2e/**`, `tests/harness/**`, `tests/nws/**` | **B** | |
| `public/**` | **B** | Static assets, icons |
| `content/**` | **R (humans)** | Agents read only. Never edit |
| `coord/PROGRESS.md` | **Shared (disjoint sections)** | Each writer edits ONLY its own section (`## Lane A` + checkpoints line for A, `## Lane B` for B, `## Research` for R). Header and `## Shared Reference` are humans only |
| `coord/A-to-B.md`, `coord/STATUS-A.md`, `docs/decisions/A.md` | **A** | |
| `coord/B-to-A.md`, `coord/STATUS-B.md`, `docs/decisions/B.md` | **B** | |
| `docs/BUILD_SPEC.md`, `AGENTS.md`, `CLAUDE.md`, `docs/PROMPTS.md`, `docs/RUNBOOK.md` | **Humans only** | Agents never edit these |
| `README.md` | **A** creates it in A-000; **B** owns it from checkpoint C4 onward | See task B-016 |

If the repo already has a different folder layout, Lane A records the real paths in `coord/REPO-MAP.md` during task A-000 and the ownership table applies to the mapped paths. Lane B must read `coord/REPO-MAP.md` before creating any file.

**If you need a change in a file you do not own:** do not touch it. Write a request in your outbox (`coord/A-to-B.md` or `coord/B-to-A.md`) using the template in section 6, then continue with other work. Never "quickly fix" the other lane's file, even a typo.

## 3. Git protocol

Both lanes commit to `main` in small, working steps. File ownership is disjoint, so rebases never conflict if everyone follows section 2.

1. Work on a **local** lane branch: Lane A uses `lane-a`, Lane B uses `lane-b`. Each lane uses its own clone or git worktree and its own `pnpm install`. The lane branch is never pushed; you push only to `main` (pushing a rebased lane branch would be rejected and tempt a force-push). Before starting a task and before reading `coord/PROGRESS.md`, always run `git fetch origin` and `git rebase origin/main` so you never act on stale info.
2. Commit after each finished subtask. Commit message format: `[A-012] short description` or `[B-007] short description`. Use the task ID from the spec. Update your own section in `coord/PROGRESS.md` in the **same commit** as the finished task so status and code never disagree.
3. Before every push, run in this order:
   ```bash
   git fetch origin
   git rebase origin/main
   pnpm install --frozen-lockfile   # only if pnpm-lock.yaml changed
   pnpm check                       # typecheck + lint + unit tests
   pnpm build                       # must succeed
   git push origin HEAD:main
   ```
   If the push is rejected because `main` moved: `git fetch origin`, `git rebase origin/main`, re-check your section of `coord/PROGRESS.md`, and push again. Never use `--force` on `main`.
4. Push to `main` at least every 45 minutes, and always at the end of a task. Never sit on unpushed work for more than 90 minutes.
5. **Never** force-push `main`. Never rewrite history that is already on `main`. Never run `git reset --hard origin/main` on top of unpushed work without first saving it to a branch.
6. If a rebase shows a conflict, you have edited a file you do not own. Abort (`git rebase --abort`), move your change out of that file, and write a request to the other lane instead.
7. If `main` is broken (typecheck, tests or build fail) after your push, fixing it is your top priority. If the other lane broke it, write `BLOCKER:` in your outbox and work on something that does not need a green build.
8. After every pull, read `coord/PROGRESS.md` and the other lane's outbox (`coord/A-to-B.md` or `coord/B-to-A.md`) and act on anything addressed to you.
9. Tag checkpoints when the spec asks (for example `git tag c1-stubs && git push origin c1-stubs`). Only Lane A creates tags.

## 4. Running locally

- Lane A dev server: `pnpm dev -p 3001`. Lane B dev server: `pnpm dev -p 3000`. Never run both lanes in the same folder.
- `.env.local` is never committed. Copy `.env.example` and ask the human for secret values.
- The app's model layer uses a **Gemini API key**, not Anthropic (`docs/BUILD_SPEC.md` assumes Anthropic; Lane A owns this change in `src/core/llm/**` and `.env.example`). Without the model API key configured, the app must still run: demo mode uses precomputed results, and model checks show `skip` with the reason "model check unavailable (no API key)". Never crash because a key is missing.

## 5. Contract rules (`src/contracts/**`)

The contracts are how the two lanes agree on data shapes. They are written in full in `docs/BUILD_SPEC.md` section 6.

1. Lane A creates them in task A-001 exactly as written in the spec, with `CONTRACT_VERSION = 1`.
2. **After checkpoint C1, changes must be additive only:** new optional fields, new union members added at the end, new schemas. Never rename, remove or retype an existing field.
3. Every change bumps `CONTRACT_VERSION` by 1 and gets an entry in `coord/A-to-B.md` explaining what was added.
4. Lane B requests contract changes through `coord/B-to-A.md`. Lane A answers within its next push.
5. Both lanes validate every API response with the zod schema from `src/contracts` (A on the way out, B on the way in). A schema failure is a bug, not something to work around with `any`.
6. No `any` in exported types. `unknown` plus zod parsing is fine.

## 6. Coordination files (`coord/`)

Every file in `coord/` has one writer **except `coord/PROGRESS.md`**, which uses strictly disjoint sections separated by static divider blocks so git rebases never conflict as long as each writer edits **only its own section**.

- `coord/PROGRESS.md` **(compact live status board — `TEAM.md` > `coord/PROGRESS.md` > `STATUS-A.md` / `STATUS-B.md`):** `TEAM.md` wins on all team rules, overrides, lane assignments, and the full checklist; `coord/PROGRESS.md` is the short at-a-glance live board and wins over `coord/STATUS-A.md` / `coord/STATUS-B.md` on live task status. Before starting and after finishing every task, run `git fetch origin` + `git rebase origin/main`, read `coord/PROGRESS.md`, then update **only your own section** (`## Lane A`, `## Lane B`, or `## Research`) in the **same commit** as the finished task. Keep each section under ~15 lines using the fixed fields (`Current task`, `Done`, `Next`, `Blockers`, `Notes`, `Last updated` in ET) and task IDs from `docs/BUILD_SPEC.md` section 14 (`A-000`..., `B-000`..., `R-001`...). Only Lane A updates the `Checkpoints` line inside `## Lane A` (`c0-scaffold`, `c1-stubs`, `c2-data`, `c3-gate`, `c4-core`, `c6-freeze`). Research teammates edit `## Research` by hand in the GitHub web editor straight on `main`. Header and `## Shared Reference` are humans only. Public repo: never put API keys, passwords, or emails in this file.
- `coord/STATUS-A.md` / `coord/STATUS-B.md` **(optional detailed lane logs):** Single writer each, kept under 30 lines for longer per-lane notes, verification summaries, or deployed URL state. If `coord/PROGRESS.md` and `coord/STATUS-A.md` / `coord/STATUS-B.md` ever disagree, **`coord/PROGRESS.md` wins**.
- `coord/A-to-B.md` / `coord/B-to-A.md`: append-only messages (single writer each). Use this template:
  ```
  ## [time ET] [TYPE] title
  TYPE is one of: REQUEST, ANSWER, CONTRACT-CHANGE, BLOCKER, FYI
  What: ...
  Why: ...
  Files involved: ...
  Needed by: task ID or time
  ```
- `coord/REPO-MAP.md`: written by Lane A once in A-000, updated only by Lane A.
- Decision log: `docs/decisions/A.md` and `docs/decisions/B.md`. Record every non-obvious choice (data table used, character counting rule, demo language, thresholds) with the reason and source.

## 7. Product rules that protect the honesty score (non-negotiable)

1. **No fake data presented as real.** Fixtures and snapshots are labeled DEMO DATA. Seeded errors are labeled "seeded test."
2. **No "passed" badge without a real gate run.** Every displayed check result comes from actually running the check.
3. **Any edit to a candidate text clears its verification.** Export re-checks on the server using the signed token and the text hash.
4. **Never trust verification status sent from the browser.** Only a server-signed token counts.
5. **Generator and verifier are separate model calls with separate context.** The verifier never sees the source text or source facts when it back-translates.
6. **All model calls are server-side.** No API key in client code, the repo, logs or error messages.
7. **Population figures are estimates with margins of error**, and the UI says so wherever they appear.
8. **The app never issues, sends or transmits alerts.** It prepares checked drafts for a human alert originator.
9. **Test results are reported exactly as measured**, including misses and false alarms, with confidence intervals. Never round up. Never hide a bad number.
10. **Unbuilt features are labeled "Planned."** No buttons that do nothing.
11. **Never invent statistics, sources, glossary entries or word lists.** Linguistic data comes only from `content/` (human-sourced) or from the FCC template file. If it is missing, show "not yet sourced" and exclude it from checks.

## 8. Required wording in the UI and docs

| Never write | Write instead |
|---|---|
| "safe", "certified", "verified correct", "approved translation" | "Passed automated checks" |
| "people who cannot read English" | "estimated people with potential language-access needs (speak English less than 'very well')" |
| "sends the alert", "lets the alert out", "publishes the alert" | "prepares a checked draft for a human alert originator" |
| "90 characters is the limit" | "Phone alerts allow up to 360 characters; some older network parts only carry 90. We test both." |
| "nobody does this", "the only tool" | "We found no free tool that..." |
| "Spanish speakers are covered" | "Phone alerts are currently issued in English and Spanish" |
| A merged Ida death count | "18 deaths in New York State (NY Attorney General, 2022)" or "13 deaths in New York City (NY Attorney General, 2025)", never mixed |

Every exported text block starts with: `UNOFFICIAL DRAFT, prepared with Last Mile. Not an official alert. Verify against the National Weather Service before sharing.`

## 9. How to work

- Do tasks **in the order listed for your lane** in `docs/BUILD_SPEC.md` section 14 unless the human says otherwise.
- Before coding a task, restate its acceptance criteria in one short list. After coding, prove each criterion (test output, screenshot description, or command output).
- Inspect real external responses (NWS API, Census API, FCC file, IEM archive) before writing parsers. Never guess field names. Record what you found in your decision log.
- Prefer boring, well-known libraries already installed. Do not add dependencies without a request (Lane B) or a decision log entry (Lane A).
- Keep functions pure in `src/core/**` (no React, no `fetch` inside pure logic; pass data in). This lets both lanes test them.
- Write unit tests for every function in `src/core/**`. Must-fail cases in the spec are mandatory tests.
- If you are blocked for more than 15 minutes, write a BLOCKER in your outbox, then switch to the next unblocked task.
- **Feature freeze is 10:00 AM ET Sunday, Dec 13, 2026.** After freeze: bug fixes, copy fixes and hiding unfinished features only.
- Submission deadline: 1:00 PM ET Sunday. No extensions.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
