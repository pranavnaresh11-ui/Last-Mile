# Technical Decisions — Lane B

## B-001: App shell, design system, API client (2026-12-13)

1. **Single dark theme.** BUILD_SPEC 16.1 gives one palette (background #0B1220 ... green #30A46C only for passed checks). Mapped onto the shadcn CSS variables in `src/app/globals.css`; no light theme. `--primary-foreground` is #0B1220 (dark text on the #4C8DF6 accent) because white on that accent is about 3.4:1, under the 4.5:1 body-text minimum.
2. **`cn` package.** Lane A's shadcn init (style `base-nova`) uses shadcn's official `cn` npm package (shadcn-ui/cn, drop-in for clsx + tailwind-merge) and Base UI (`@base-ui/react`) primitives instead of Radix. Lane B components follow the same convention.
3. **API client.** `src/lib/client/api.ts` parses every response with its `src/contracts` schema and throws `ApiClientError` (`schema_mismatch`, `network`, or the server's ApiError code). Request inputs use `z.input<>` so schema defaults (`runModelChecks`, `demoSimulation`) stay optional for callers.
4. **Placeholder pages.** `/alerts`, `/prepare`, `/check`, `/honesty`, `/planned` render a "being built" empty state (no buttons) until their tasks land, so no nav link 404s.

## H-6 decision (2026-12-13)

B-004 builds on Pranav's pre-scraped `data/fcc/**` (verified 270 templates = 15 languages x 18 alert types, same shape as the B-004 `FccTemplate` interface; the Spanish Tornado Warning / Tornado Emergency labels are swapped in the FCC source per Lane A's FYI, to be verified in B-004). B-003 recaptures a WEA-type NWS sample because the saved `scripts/nws/sample-active.json` (10 Flood/Marine alerts) has no CMAMtext/CMAMlongtext fields and no null-geometry alerts.
