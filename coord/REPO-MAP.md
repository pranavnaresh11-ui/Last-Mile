# Repository Map (`coord/REPO-MAP.md`)

> Written by Lane A in **A-000**. Lane B should read this before starting B-001.

## Framework & Key Versions

- **Next.js**: `16.5.1` (App Router, `src/` directory, import alias `@/*`)
- **React**: `19.3.1`
- **TypeScript**: `5.x` (`strict: true`, `noUncheckedIndexedAccess: true`)
- **Tailwind CSS**: `4.3.3` (via `@tailwindcss/turbopack` `4.3.3`)
- **zod**: `4.6.7`
- **Package Manager**: `pnpm` (`12.29.0` via Corepack)
- **Route/Page `params` behavior**: **Yes — `params` (and `searchParams`) are `Promise`s in Next.js 16.5.1.** Every dynamic route handler (`context: { params: Promise<{ id: string }> }`) and page must `await params`.
- **`next.config.ts` note**: `cacheComponents: true` from `create-next-app` was removed so API routes can export `dynamic = "force-dynamic"` per Build Spec Section 7. `outputFileTracingIncludes` maps `"/api/**"` to `["./data/**", "./content/**"]`.

## Actual Paths for `AGENTS.md` Ownership Table

| Spec Entry | Actual Repo Path | Owner |
| --- | --- | --- |
| Agent rules | `AGENTS.md`, `CLAUDE.md` | Humans only |
| Spec / kit docs | `docs/BUILD_SPEC.md`, `docs/PROMPTS.md`, `docs/RUNBOOK.md`, `docs/archive/` | Humans only |
| README | `README.md` | A creates; B owns from C4 |
| Root configs & lockfile | `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `next.config.ts`, `tsconfig.json`, `eslint.config.mjs`, `vitest.config.ts`, `playwright.config.ts`, `components.json`, `.env.example`, `.gitignore` | Lane A |
| Lane A coord & decisions | `coord/REPO-MAP.md`, `coord/STATUS-A.md`, `coord/A-to-B.md`, `docs/decisions/A.md` | Lane A |
| Lane B coord & decisions | `coord/STATUS-B.md`, `coord/B-to-A.md`, `docs/decisions/B.md` | Lane B |
| Research content | `content/` (`languages/`, `glossary/`, `copy/`, `human-review/`, `must-preserve.json`, `facts.md`, `SOURCES.md`, `README.md`) | Research (R) only |
| Generated data (A) | `data/census/`, `data/demo/` | Lane A |
| Generated data (B) | `data/fcc/`, `data/harness/`, `data/metrics/` | Lane B |
| Scripts (A) | `scripts/census/`, `scripts/demo/` | Lane A |
| Scripts (B) | `scripts/nws/`, `scripts/fcc/`, `scripts/harness/` | Lane B |
| Shared contracts & fixtures | `src/contracts/` & `src/contracts/fixtures/` | Lane A (additive-only after C1) |
| Isomorphic character limits | `src/core/limits/` | Lane A |
| Live NWS feed | `src/core/nws/` | Lane B (after C1) |
| Core engine modules | `src/core/currency/`, `src/core/geo/`, `src/core/gate/`, `src/core/llm/`, `src/core/languages/`, `src/core/glossary/`, `src/core/security/`, `src/core/util/` | Lane A |
| Core evaluation & FCC modules | `src/core/fcc/`, `src/core/harness/`, `src/core/metrics/` | Lane B |
| API routes (A) | `src/app/api/health/`, `src/app/api/alert-status/[id]/`, `src/app/api/impact/`, `src/app/api/impact/units/`, `src/app/api/gap-summary/`, `src/app/api/languages/`, `src/app/api/compose/`, `src/app/api/verify/`, `src/app/api/export/` | Lane A |
| API routes (B) | `src/app/api/alerts/`, `src/app/api/alerts/[id]/` | Lane B (after C1) |
| App pages & UI | `src/app/` (non-API), `src/components/`, `src/features/`, `src/lib/client/`, `src/hooks/`, `src/stores/`, `public/` | Lane B |
| Tests (A) | `tests/core/` | Lane A |
| Tests (B) | `tests/nws/`, `tests/harness/`, `tests/ui/`, `tests/e2e/` | Lane B |
