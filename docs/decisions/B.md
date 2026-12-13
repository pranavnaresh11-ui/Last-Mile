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

## B-004: FCC template answer key (2026-12-13)

1. **Built on Pranav's pre-scraped files (H-6).** Re-ran `scripts/fcc/parse.ts` on the saved FCC .docx: output was byte-identical to the committed `data/fcc/templates.json` and `summary.json` before my change. Structure (from mammoth HTML): one heading "<Language> Templates" before each of 15 tables; each row is (English title, template text). Languages: en, ar, zh-Hans, zh-Hant, fr, de, ht, hi, it, ko, pt, ru, es, tl, vi. 18 alert types in every language, no gaps, no empty texts.
2. **Spanish Tornado Warning is missing in the source, not swapped.** Both Spanish tornado rows carry Tornado Emergency wording. Fix by content: the parser now compares each Warning row's uppercase hazard phrase with its Emergency row (tornado and flash flood pairs, all languages) and flags a match with `sourceIssue`. Only es/tornado_warning is flagged. The row stays verbatim (no invented text); `findTemplate` never returns flagged rows. `summary.json` gains `usableTemplates` (269) and `sourceIssues`.
3. **Slot differences** (7, logged in summary.json anomalies) are kept as the FCC wrote them. One row (ht/flash_flood_warning) writes `[ URL ]` with spaces; `fillTemplate` accepts that.
4. **fillTemplate** removes only an unfilled [URL]; unfilled SENDING AGENCY/LOCATION/TIME stay visible as placeholders so a human sees what is missing. Then tidies spaces before punctuation and doubled spaces.
5. **Split modules.** `src/core/fcc/fill.ts` is pure and browser-safe; `src/core/fcc/index.ts` re-exports it and adds `loadFccTemplates()` (reads the JSON with fs, cached). Not marked server-only so scripts (tsx) and the harness can use it.
6. **Lengths (English, graphemes):** Earthquake Warning 83 is the only one under 90; six are over 360 (Tornado Emergency 392 is the longest). Source: data/fcc/summary.json.
7. **NWS mapping** stays exactly the spec 8.1 list; all its values are FCC keys (type-checked). Avalanche, fire, hazmat, 911 outage, earthquake, boil water and test types have no NWS warning product in the mapping and map to null for NWS alerts.

## B-005: Alert page, map and impact panel (2026-12-13)

1. **Route** `src/app/alerts/[id]/page.tsx` (server, awaits `params`/`searchParams`) renders the client `AlertView`. Ids starting `demo-` always use demo mode, so a shared demo link never hits NWS.
2. **Impact headline** leads with people with potential language-access needs who speak a language other than English or Spanish (lepOtherThanSpanish, with its 90% range), then Spanish ("Phone alerts are currently issued in English and Spanish"), then the no-FCC-template share. The share is floored to one decimal (0.36773 shows as 36.7%), never rounded up (AGENTS.md 7.9).
3. **Split method wording (contract v2):** `tableUsed` "C16001+B16001_puma_split" shows as "Detailed languages split from broad Census groups using PUMA-level shares (an approximation)." Per-language `splitMethod` "puma_share_split" shows "(split by PUMA shares)". Every server `warnings[]` line and the disclaimer are shown verbatim.
4. **Language rows** flag: carried by phone alerts / FCC template from June 2028 / No FCC template (amber, the gap). "Write alert in X" is a real link to the Studio only when `supportedByLastMile` is true; otherwise the row says "Not yet supported: no sourced word lists" (no dead button, AGENTS.md 7.10). Until the test lab runs (B-009/B-010) supported languages say "Word lists sourced, not yet measured", never "tested". First 12 rows shown, with "Show all N languages".
5. **Map** (MapLibre 6.22, OpenFreeMap "liberty" vector style; after 5 s without a style load it switches to OpenStreetMap raster tiles with attribution). Tracts shaded by `lepShare` in a 5-step single-hue blue ramp (breaks 5/10/20/30%), warning polygon in red outline. Click a tract for its share, allocated count (under 100 shown as "under 100") and the fraction inside the warning. The map is `aria-hidden`; every number is in the panel, and the legend is plain text.
6. **MapLibre worker served from `public/maplibre/`.** MapLibre 6 locates its worker next to the module URL, which the Next bundle breaks ("Worker failed to load"). `public/maplibre/maplibre-gl-worker.mjs` is a verbatim copy of `node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs` (BSD-3, LICENSE.txt kept beside it) set with `setWorkerUrl`. A unit test fails if the copy drifts from the installed version, so a dependency bump forces a re-copy.
7. **Canvas sizing:** a ResizeObserver calls `map.resize()`; without it the canvas kept its first-paint width inside the grid.
8. Visual check (Chrome via Playwright, 1280 and 390 wide, demo Ida alert): no console errors; map, legend, impact numbers (≈ 929,365; Spanish ≈ 889,757; 36.7% / ≈ 341,762 no template), 42 languages with Bengali #4 and Vietnamese #27 linking to the Studio.
9. **Fix after rebase (01:05):** contract v3 (A-007) added sourceTextOrigin "headline+description" while B-005 was in flight, and the B-005 push was made without re-running typecheck after the rebase, so main failed typecheck for a few minutes. Fixed: the Source text panel has a label for the new value, and `chooseComposeSource` now returns "headline+description" for the last fallback (answers my 00:55 REQUEST). From now on Lane B re-runs `pnpm check` after every rebase before pushing.

## B-006: Translation Studio, budget bar, phone preview (2026-12-13)

1. **Route** `/alerts/[id]/studio?lang=&format=&mode=`; language and format live in the URL (router.replace), so a link reproduces the view. Languages come from `/api/languages` (only languages with sourced content files), sorted by this polygon's estimate.
2. **State is a pure reducer** (`src/features/studio/logic.ts`, unit-tested). The gate result remembers the exact text it checked (`checkedText`). Any edit nulls the token at once, and the pill reads "Not checked (edited)" whenever the shown text differs from the checked text. Typing the text back does not bring the token back: it must be checked again. A verify result that returns after the user typed more covers only what it checked. Export is allowed only for a real, unedited `passed_automated` result with a token (the server re-checks anyway).
3. **Stub responses are never shown as results.** Until A-008, `/api/compose` and `/api/verify` return fixtures (textHash all zeros, text "STUB: ..."). `isPlaceholderGate` detects these: the pill stays "Not checked yet" and the page says "Placeholder response: the server's checks are not built yet" (AGENTS.md 7.2). This switches itself off once real results arrive; nothing to change at C3.
4. **Budget bar** uses `countText` in the browser: orange above 90% of the limit, red when over, with word, count, encoding and SMS segments as text (role=meter, aria-valuetext). UCS-2 note from spec 16.5.2.
5. **Phone preview** uses `truncateToLimit` (never splits a grapheme): kept text, red rule, struck-through cut part, caption "A phone would cut this off."
6. **Formats:** 360 and 90 are checked by the server today. SMS, Radio and Flyer tabs carry PlannedTag until A-016; they still show the live budget and cut-off for typed text, and the Generate button is replaced by a sentence (no dead button).
7. **Translator:** "FCC official template" is offered only when the language has FCC templates and the alert has an alertTypeKey; otherwise it is disabled with the reason.
8. **Demo mode** button reads "Load precomputed draft and checks"; the server's `note` ("Precomputed on ... with ...") is shown verbatim.
9. Tests use real text: the Vietnamese FCC Flash Flood Warning filled with the spec 15.3 demo values (fits 360; cut at exactly 90 graphemes on wea90), and the Bengali sentence from the compose fixture (UCS-2, graphemes fewer than code units, no split grapheme).
10. Visual check (Chrome, 1280): Vietnamese on the 90 tab shows 138 of 90, 48 over, red bar, cut after "tình huống ngu"; placeholder notice shown; no console errors.
