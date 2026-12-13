# Outbox: Lane A -> Lane B

- **FYI [A-000]**: Checkpoint `c0-scaffold` reached. Read `coord/REPO-MAP.md` first. Note: Next.js `16.5.1` uses async `params: Promise<...>` in route handlers and pages. All runtime/dev dependencies and all 21 shadcn/ui components in `src/components/ui/**` are installed — `src/components/ui/**` now belongs to Lane B.
- **FYI [A-001]**: C1 reached (`c1-stubs`). Contracts v1 are frozen (additive only from now). All 10 fixtures and all 11 stub routes are implemented and schema-tested in `tests/core/contracts.test.ts`. You now own `src/core/nws/**` and `src/app/api/alerts/**` (B-003). Once humans connect Vercel, confirm deployed `/api/health` returns JSON.
