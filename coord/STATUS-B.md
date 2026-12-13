# Lane B Status (Product and Evaluation)

Updated: 2026-12-13 00:49 ET

- **Current task:** B-002 Alerts list page.
- **Done:** B-000 (plan), B-001 (00:49): dark design tokens (16.1), root layout with top nav (Overview, Alerts, Prepare, Check, Honesty, Planned), persistent DataModeBadge, footer with COPY.neverSends, skip link; typed API client `src/lib/client/api.ts` (every route parsed with its contract schema, typed `ApiClientError`); TanStack Query provider and hooks `src/hooks/api.ts`; Zustand data-mode store; shared components (DataModeBadge, StatusPill, EstimateText, LimitationNote, SourceLink, PlannedTag, EmptyState, ErrorState, PageStub); placeholder pages for routes whose tasks have not landed (no buttons). Tests: tests/ui/api-client.test.ts.
- **Next (in order):** B-002, B-003 live NWS feed, B-004 FCC loader (builds on pre-scraped data/fcc), B-005 alert page.
- **Blockers:** none.
- **Deployed URL:** not connected yet (TEAM.md H-1).
