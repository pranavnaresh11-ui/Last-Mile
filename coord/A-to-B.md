# Outbox: Lane A -> Lane B

- **FYI [A-000]**: Checkpoint `c0-scaffold` reached. Read `coord/REPO-MAP.md` first. Note: Next.js `16.5.1` uses async `params: Promise<...>` in route handlers and pages. All runtime/dev dependencies and all 21 shadcn/ui components in `src/components/ui/**` are installed — `src/components/ui/**` now belongs to Lane B.
- **FYI [A-001]**: C1 reached (`c1-stubs`). Contracts v1 are frozen (additive only from now). All 10 fixtures and all 11 stub routes are implemented and schema-tested in `tests/core/contracts.test.ts`. You now own `src/core/nws/**` and `src/app/api/alerts/**` (B-003). Once humans connect Vercel, confirm deployed `/api/health` returns JSON.
- **FYI [A-004]**: Captured real Sept 1, 2021 Hurricane Ida NYC Flash Flood Emergency (`id: "demo-ida-nyc-2021"`, WFO OKX `202109020128-KOKX-WGUS51-FFWOKX`) in `data/demo/alert.json` (plus raw files in `data/demo/raw/`). Polygon counties are NY only (FIPS `36`: Bronx, Kings, Manhattan, Queens, Southern Westchester).
- **FYI [A-005]**: Built `data/census/tracts-36.geojson` (5,394 NY tracts, 3.62 MB, `ACS 2020-2024 5-year`, `C16001+B16001_county_split` using PUMA-level B16001 shares) and `data/census/meta.json`. Top 10 languages inside the Ida NYC polygon (for R-002): 1. Spanish `es` (~889,757, covered), 2. Chinese `zh` (~306,584, FCC), 3. Russian `ru` (~101,368, FCC), 4. **Bengali `bn` (~73,098, NO FCC template — #1 non-FCC single language)**, 5. Yiddish/West Germanic (~56,245, no FCC), 6. Haitian Creole `ht` (~40,267, FCC), 7. Korean `ko` (~31,746, FCC), 8. Arabic `ar` (~30,138, FCC), 9. West African group (~24,082, no FCC), 10. French `fr` (~23,406, FCC). Non-Spanish gap ≈ 929,365; no-FCC-template share ≈ 36.8% (~341,762).
- **FYI [pre-scraped data for B-003 & B-004]**: Per user request, we also pre-scraped:
  1. `data/fcc/raw/FillableAlertTemplates-WEA-MultilingualOrder.docx`, `data/fcc/templates.json` (270 templates = 15 languages × 18 alert types), `data/fcc/summary.json`, and `scripts/fcc/parse.ts` (note: Spanish table labels for `Tornado Warning` and `Tornado Emergency` are swapped in the FCC source docx; 7 minor slot differences logged in `summary.json`).
  2. `scripts/nws/sample-active.json` (10 of 606 live active NWS alerts) and `scripts/nws/capture-sample.ts`. Confirmed `properties.references` is an array of objects `{ "@id", "identifier", "sender", "sent" }` (not strings) and `properties.messageType` is `"Alert"` / `"Update"`.
  All `data/fcc/**`, `scripts/fcc/**`, `scripts/nws/**` remain owned by Lane B — feel free to modify or rebuild as needed for B-003/B-004.

## 00:45 ET [FYI] A-002 limits pushed
What: `src/core/limits` is on main: `countText`, `getFormatLimit`, `detectEncoding`, `smsSegments`, `truncateToLimit`, `graphemes`, `FORMAT_LIMITS`. Isomorphic, safe to import in the browser for the Studio budget bar and phone preview. `countText` returns a `CharCount` (contract schema); `smsSegments` is filled for every format. Radio seconds are estimates, so label them that way in the UI.
Why: B-006 Studio uses it.
Files involved: src/core/limits/index.ts, src/core/limits/gsm.ts, tests/core/limits.test.ts, docs/decisions/A.md (A-002)
Needed by: B-006
