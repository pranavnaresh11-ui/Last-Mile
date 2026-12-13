# Last Mile — Agent Rules (`AGENTS.md` / `CLAUDE.md`)

> **Status**: Final rules for the Blind Spot Hackathon (**Last Mile**, Build Spec v3).
> **Deadline**: Sunday Dec 13, 2026, 1:00 PM ET (feature freeze: 10:00 AM ET; target submit: 12:30 PM ET).
> Where anything conflicts, `docs/BUILD_SPEC.md` and `AGENTS.md` win. `CLAUDE.md` is kept identical to `AGENTS.md`.

---

## 1. Roles and Lanes

Two AI coding agents build in parallel, plus two research teammates (**R**):

- **Lane A (Engine)**: repo bootstrap, contracts/fixtures, Census data & impact math, limits, verification gate, LLM layer, UpdateLock, export, and most API routes.
- **Lane B (Product & Evaluation)**: design system, app shell, API client, all UI pages, live NWS feed (after C1), FCC templates answer key, corruption/test harness, metrics math, and E2E tests.
- **Research (R)**: sourced linguistic data, glossaries, must-preserve lists, copy, fact-checks, and sources under `content/**` only.

No file has two owners. Never edit a file owned by another lane; post a `REQUEST` in your outbox instead.

---

## 2. File Ownership Table

| Path | Owner | Notes |
| --- | --- | --- |
| `AGENTS.md`, `CLAUDE.md` | Humans only | Keep identical |
| `docs/BUILD_SPEC.md`, `docs/PROMPTS.md`, `docs/RUNBOOK.md`, `docs/archive/**` | Humans only | Reference docs |
| `README.md` | A creates, B owns from C4 | B writes final README in B-016 |
| `package.json`, `pnpm-lock.yaml`, `next.config.ts`, `tsconfig.json`, `eslint.config.mjs`, `vitest.config.ts`, `playwright.config.ts`, `components.json`, `.env.example`, `.gitignore` | Lane A | All deps installed in A-000 |
| `coord/REPO-MAP.md`, `coord/STATUS-A.md`, `coord/A-to-B.md`, `docs/decisions/A.md` | Lane A | Single writer |
| `coord/STATUS-B.md`, `coord/B-to-A.md`, `docs/decisions/B.md` | Lane B | Single writer (empty header created in A-000) |
| `content/**` | Research (R) only | Agents read only |
| `data/census/**`, `data/demo/**` | Lane A | Generated |
| `data/fcc/**`, `data/harness/**`, `data/metrics/**` | Lane B | Generated (`cache/` gitignored) |
| `scripts/census/**`, `scripts/demo/**` | Lane A | Build/capture scripts |
| `scripts/nws/**`, `scripts/fcc/**`, `scripts/harness/**` | Lane B | Fetch/parse/harness scripts |
| `src/contracts/**` | Lane A | Shared; additive-only after C1 |
| `src/core/limits/**` | Lane A | Isomorphic (no Node APIs) |
| `src/core/nws/**` | Lane B (after C1) | Stub created by A in A-001; B owns from C1 |
| `src/core/currency/**`, `src/core/geo/**`, `src/core/gate/**`, `src/core/llm/**`, `src/core/languages/**`, `src/core/glossary/**`, `src/core/security/**`, `src/core/util/**` | Lane A | `llm`, `security`, `geo/load*` are `server-only` |
| `src/core/fcc/**`, `src/core/harness/**`, `src/core/metrics/**` | Lane B | `corrupt*.ts`, `metrics/**`, `fcc/fill.ts` are isomorphic |
| `src/app/api/**` | Lane A | Except `src/app/api/alerts/**` = Lane B after C1 |
| `src/app/**` (all pages/layouts/css), `src/components/**`, `src/features/**`, `src/lib/client/**`, `src/hooks/**`, `src/stores/**`, `public/**` | Lane B | `src/components/ui/**` seeded by A in A-000, owned by B thereafter |
| `tests/core/**` | Lane A | Unit tests |
| `tests/nws/**`, `tests/harness/**`, `tests/ui/**`, `tests/e2e/**` | Lane B | Unit + E2E tests |

---

## 3. Git Rules

1. Work on a **local** lane branch (`lane-a` or `lane-b`) or directly rebase onto `main`. Lane branches stay local — never push lane branches so only `main` deploys on Vercel.
2. Before every push to `main`:
   - `git fetch origin && git rebase origin/main`
   - Run `pnpm check` (`typecheck` + `lint` + `test`) and `pnpm build` — both must be green.
3. Push small, frequent commits with task prefix: `[A-001] contracts, fixtures, stub routes`.
4. **Never force-push `main`.**
5. If a merge conflict occurs, you touched a file you do not own: abort the rebase, move the change out, and write a `REQUEST` in your outbox (`coord/A-to-B.md` or `coord/B-to-A.md`).
6. Do not start a task whose dependencies are not yet on `main`; pick the next unblocked task and note it in your status file.

---

## 4. Coordination Protocol

- Lane A writes `coord/STATUS-A.md` and `coord/A-to-B.md`, and logs technical decisions in `docs/decisions/A.md`.
- Lane B writes `coord/STATUS-B.md` and `coord/B-to-A.md`, and logs technical decisions in `docs/decisions/B.md`.
- Use message prefixes in outboxes: `FYI:`, `REQUEST:`, `CONTRACT-CHANGE:`, `BUG:`.
- Always read the other lane's outbox before starting each task.

---

## 5. Contract Rules

1. `src/contracts/**` imports **only** `zod` (and sibling contract files).
2. Contracts are frozen at checkpoint **C1 (`c1-stubs`)**. After C1, changes are **additive only** (new optional fields, new enum values only if backwards-compatible, new files/routes) and require a `CONTRACT-CHANGE:` message in `coord/A-to-B.md`.
3. Do not change cross-lane function signatures (`src/core/limits`, `src/core/gate`, `src/core/llm`, `src/core/languages`, `src/core/fcc`, `src/core/harness`, `src/core/nws`) without a `CONTRACT-CHANGE:` message.

---

## 6. Module Boundaries

- **Isomorphic** (browser may import; NO `fs`, NO Node `crypto`, NO `process.env`):
  `src/contracts/**`, `src/core/limits/**`, `src/core/harness/corrupt*.ts`, `src/core/metrics/**`, `src/core/fcc/fill.ts`, `hashText` (via `@noble/hashes`).
- **Server-only** (MUST have `import "server-only";` at top):
  `src/core/llm/**`, `src/core/security/**`, `src/core/geo/load*.ts`, and anything reading files or `process.env`.
- **UI code** (`src/app` pages, `src/components`, `src/features`) never imports server-only modules. It talks to the server only through `/api/*` via `src/lib/client/**`.
- **API routes** must export `export const runtime = "nodejs";` and `export const dynamic = "force-dynamic";` (plus `export const maxDuration = 60;` for model/heavy routes) and validate responses with zod before sending.

---

## 7. Honesty, Sourcing, and Safety Rules

1. **Never fabricate** polygons, translations, metrics, or sources.
2. **Never use unverified claims** from Build Spec Section 3.2 until Research confirms them with a primary source in `content/facts.md`.
3. **Never claim** Last Mile sends official alerts or guarantees safety. Always show limitations and the `UNOFFICIAL DRAFT` export header.
4. **Never hide misses**: every corrupted test case that passes the gate must be published in `misses`. Never tune the gate on the test set without rerunning everything and logging it.
5. **No model checks = never `passed_automated`**: when `ANTHROPIC_API_KEY` is missing or budget is exhausted, model checks are `skip` and status becomes `needs_human`.
6. **Never commit secrets** or expose `ANTHROPIC_API_KEY` / `VERIFY_SIGNING_SECRET` to client bundles.

---

## 8. Required Wording

- All canonical UI and export strings live in `src/contracts/copy.ts` (`COPY`).
- **Both lanes must import from `src/contracts/copy.ts`** — never retype product tagline, export header, status labels, impact disclaimer, character limit note, `neverSends`, seeded/simulated labels, limitations, or reviewer checklist.
- Verified facts wording must follow Build Spec Section 3.1 exactly (e.g., never merge NYC's 13 deaths with NY State's 18 deaths; 360 characters is the standard WEA limit and 90 characters is the legacy stress test).
