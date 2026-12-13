# Technical Decisions — Lane B

## B-001: App shell, design system, API client (2026-12-13)

1. **Single dark theme.** BUILD_SPEC 16.1 gives one palette (background #0B1220 ... green #30A46C only for passed checks). Mapped onto the shadcn CSS variables in `src/app/globals.css`; no light theme. `--primary-foreground` is #0B1220 (dark text on the #4C8DF6 accent) because white on that accent is about 3.4:1, under the 4.5:1 body-text minimum.
2. **`cn` package.** Lane A's shadcn init (style `base-nova`) uses shadcn's official `cn` npm package (shadcn-ui/cn, drop-in for clsx + tailwind-merge) and Base UI (`@base-ui/react`) primitives instead of Radix. Lane B components follow the same convention.
3. **API client.** `src/lib/client/api.ts` parses every response with its `src/contracts` schema and throws `ApiClientError` (`schema_mismatch`, `network`, or the server's ApiError code). Request inputs use `z.input<>` so schema defaults (`runModelChecks`, `demoSimulation`) stay optional for callers.
4. **Placeholder pages.** `/alerts`, `/prepare`, `/check`, `/honesty`, `/planned` render a "being built" empty state (no buttons) until their tasks land, so no nav link 404s.

## H-6 decision (2026-12-13)

B-004 builds on Pranav's pre-scraped `data/fcc/**` (verified 270 templates = 15 languages x 18 alert types, same shape as the B-004 `FccTemplate` interface; the Spanish Tornado Warning / Tornado Emergency labels are swapped in the FCC source per Lane A's FYI, to be verified in B-004). B-003 recaptures a WEA-type NWS sample because the saved `scripts/nws/sample-active.json` (10 Flood/Marine alerts) has no CMAMtext/CMAMlongtext fields and no null-geometry alerts.

## B-002: Alerts list (2026-12-13)

1. **Live is the default on /alerts** (`?mode=live`), with a "Live alerts / Sample data" switch. The Overview's demo button links straight to the Ida replay, so judges never depend on the live feed.
2. **Pinned Ida card is always first** and the demo id is filtered out of the list below it, so it never appears twice.
3. **Severity filter is "this severity or worse"** (Extreme, Severe, Moderate, Minor order from spec 8.1), not an exact match: an emergency manager wants "Severe or worse".
4. **Native form controls** (checkbox, select) for the filters: keyboard and screen-reader behaviour for free, no custom widget risk.
5. **Times** show relative ("in 2 h 5 min") plus absolute in Eastern Time, because the demo and the team are in ET; the zone abbreviation is always shown.
6. **Smoke check:** `pnpm build && pnpm start -p 3000`; /, /alerts, /alerts?mode=demo, /prepare, /check, /honesty, /planned, /api/health, /api/alerts?mode=demo all return 200 with the expected text.

## B-003: Live NWS feed (2026-12-13)

1. **Inspected real responses first** (recon run tonight, 610 active + 500 history alerts). Field names, shapes and absences are listed in coord/B-to-A.md (00:55 ANSWER). Saved verbatim samples: `scripts/nws/sample-active.json` (10 active alerts: 7 null-geometry, 3 polygon, Alert + Update), `scripts/nws/sample-extra.json` (2 forecast-zone responses, one replaced alert from history, one Cancel).
2. **No WEA phone text in the API.** `CMAMtext`/`CMAMlongtext` were not observed in any live or history alert, so live composeSource uses headline + instruction (spec fallback). The parser still reads them if present. BUILD_SPEC 3.2 listed those names as unverified: status is now "not observed".
3. **Emergency tag.** Spec uses the damage-threat parameters (CATASTROPHIC); they were not observed, so we also accept the phrase "FLASH FLOOD EMERGENCY" / "TORNADO EMERGENCY" in headline or description (that is how the Ida product states it).
4. **Zones only in the detail view.** 98% of active alerts have no polygon. The list does not fetch zone shapes (it would mean hundreds of requests); it labels such alerts `geometrySource: "zones"`. `getAlertDetail` fetches the zones (max 8 at once, 5 s each, cached by URL) and unions them with Turf; if none succeed, geometry is null and geometrySource "none".
5. **impactAvailable from SAME codes**, not a bbox test: each alert lists its counties in `geocode.SAME` ("0SSCCC"); state FIPS 01-56 are matched against data/census/meta.json. Exact, and needs no geometry. Marine zones (57+) never count.
6. **Stale/offline** exactly per spec: 60 s cache; on failure serve last good copy with `stale: true` (dataMode "stale" once older than 10 min, else "live"); nothing cached gives "offline" with a warning pointing at the Ida replay. Two retries at 500/1500 ms, 8 s timeout.
7. **User-Agent** from env NWS_USER_AGENT, fallback "(LastMile hackathon, contact pending)" (TEAM.md H-2). Removed the personal email default from `scripts/nws/capture-sample.ts`.
8. **Last fallback label.** headline + description has no sourceTextOrigin value in contract v1; labeled "headline+instruction" for now and requested an additive enum member from Lane A.
9. **Detail route** defaults to live for non-demo ids, returns 502 upstream_unavailable when NWS is down, and adds a warning when the area came from zones. Live smoke test: 614 alerts listed; a zones-only Storm Watch detail returned a MultiPolygon in about 0.5 s. List payload about 430 KB.
