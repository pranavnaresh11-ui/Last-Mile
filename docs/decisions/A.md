# Technical Decisions — Lane A

## A-000: Repository bootstrap and audit (2026-12-12)

1. **Branch & prior commit preservation**: `origin/master` contained an initial Pixel Agent Deck commit (`4677a4f`, `CONTEXT.md` and `README.md`). Created `main` from `origin/master` so no teammate history is lost. Preserved `CONTEXT.md` at root and moved the prior `README.md` to `docs/archive/README-pixel-agent-deck.md` per A-000 Step 1.
2. **Next.js 16.5.1 `next.config.ts`**: Removed `cacheComponents: true` (added by `create-next-app@16.5.1`) because `cacheComponents` conflicts with `export const dynamic = "force-dynamic"` required on all API route handlers by Build Spec Section 7. Added `outputFileTracingIncludes: { "/api/**": ["./data/**", "./content/**"] }`.
3. **pnpm v12 build scripts (`pnpm-workspace.yaml`)**: Explicitly configured `allowBuilds` with `esbuild: true` (required by `tsx` and `vitest`) and `sharp: false`, `unrs-resolver: false`, `better-sqlite3: false`, `msgpackr-extract: false` so `pnpm install` exits cleanly without `ERR_PNPM_IGNORED_BUILDS`.
4. **`.gitignore`**: Kept `.env*` and added `!.env.example` so `.env.example` is tracked in git while all real `.env` / `.env*.local` files remain ignored.

## A-001: Contracts, fixtures, stub routes (2026-12-12)

1. **Contract fidelity**: Created all 14 files in `src/contracts/**` verbatim from Build Spec v3 Section 6, verified against `zod@4.6.7` and TypeScript `strict: true` + `noUncheckedIndexedAccess: true`.
2. **API route response validation**: Added `src/core/util/apiResponse.ts` (`validatedJson` + `apiError`) so every API route validates its response against its Zod schema before returning (returning 500 `ApiError` on schema failure).
3. **NWS stub ownership handoff**: Created `src/core/nws/index.ts` exporting `getAlerts` and `getAlertDetail` with `import "server-only";`, called by `/api/alerts` and `/api/alerts/[id]`. Ownership of `src/core/nws/**` and `src/app/api/alerts/**` transfers to Lane B at C1 (`c1-stubs`).
