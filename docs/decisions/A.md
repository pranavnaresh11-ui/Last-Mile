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

## A-004: Hurricane Ida NYC Demo Snapshot Capture (2026-12-13)

1. **IEM API discovery**: Inspected `https://mesonet.agron.iastate.edu/api/1/openapi.json` first (did not guess URLs).
2. **Exact URLs used** (retrieved `2026-12-13`):
   - SBW polygons: `https://mesonet.agron.iastate.edu/api/1/vtec/sbw_interval.geojson?begints=2021-09-01T22:00:00Z&endts=2021-09-02T08:00:00Z&wfo=OKX&ph=FF`
   - Raw product text: `https://mesonet.agron.iastate.edu/api/1/nwstext/202109020128-KOKX-WGUS51-FFWOKX`
3. **Target event**: WFO OKX `eventid=40` (`2021-09-02T01:28:00Z` / 9:28 PM EDT Sept 1, 2021), `...FLASH FLOOD EMERGENCY FOR NEW YORK CITY METRO...`, `FLASH FLOOD DAMAGE THREAT...CATASTROPHIC`, counties `NYC005, NYC047, NYC061, NYC081, NYC119` (NY only: Bronx, Kings/Brooklyn, Manhattan, Queens, Southern Westchester).
4. **Files**: `scripts/demo/capture.ts`, `data/demo/raw/sbw-okx-ida-2021.geojson`, `data/demo/raw/202109020128-KOKX-WGUS51-FFWOKX.txt`, and `AlertDetailSchema`-validated `data/demo/alert.json`.

## A-005: US Census ACS 2020-2024 5-Year Tract Dataset (2026-12-13)

1. **Vintage & availability**: Confirmed `2024` (`ACS 2020-2024 5-year`) is the latest ACS 5-year vintage (`2025` returned 404).
2. **Source files (no API key needed — official `www2.census.gov` ACS Table-Based Summary Files)**:
   - `https://www2.census.gov/programs-surveys/acs/summary_file/2024/table-based-SF/data/5YRData/acsdt5y2024-b16001.dat`
   - `https://www2.census.gov/programs-surveys/acs/summary_file/2024/table-based-SF/data/5YRData/acsdt5y2024-c16001.dat`
   - `https://www2.census.gov/geo/docs/maps-data/data/rel2020/2020_Census_Tract_to_2020_PUMA.txt`
   - `https://www2.census.gov/geo/tiger/GENZ2024/shp/cb_2024_36_tract_500k.zip`
3. **B16001 geography finding (resolves Build Spec Section 3.2)**: Verified directly from `acsdt5y2024-b16001.dat` (3,202 total rows) that `B16001` is **not published at census tract or county level** — its finest published geography is **PUMA** (`795P200US`, 144 PUMAs in NY, ~55 in NYC). Tract-level `C16001` (5,397 NY tracts) provides direct counts for Spanish, Chinese, Korean, Vietnamese, Tagalog, and Arabic; broad groups are split using each tract's exact 2020 PUMA `B16001` language shares (finer than county level in NYC), with split MOE approximated as `groupMoe * share`.
4. **Output & size**: `data/census/tracts-36.geojson` (5,394 simplified NY tracts, **3.62 MB**, 10% mapshaper simplify, precision `0.00001`) and `data/census/meta.json`.
5. **Queens spot checks logged**:
   - `36081004300` (Tract 43): `pop5=[1855, 354]`, `lepAll=[464, 192.32]`, `es=[293, 142]`, `zh=[60, 66]`, `bn=[17.17, 21.21]`
   - `36081005400` (Tract 54): `pop5=[5242, 744]`, `lepAll=[1157, 375]`, `es=[524, 296]`, `zh=[21, 36]`, `bn=[121.77, 56.53]`, `vi=[48, 72]`
   - `36081005900` (Tract 59): `pop5=[3747, 622]`, `lepAll=[721, 228.94]`, `es=[269, 100]`, `bn=[46.97, 25.5]`
6. **Ida NYC polygon preliminary intersection**: 2,383 NY tracts intersected (`88.0%` of polygon area; remainder is NY Harbor / Hudson River / Long Island Sound water). Estimates: `lepAll ≈ 1,819,122`, `lepSpanish ≈ 889,757`, `lepOtherThanSpanish ≈ 929,365`, `lepNoFccTemplate ≈ 341,762` (`36.8%` of non-Spanish gap). **#1 single no-FCC-template language: Bengali (`bn`, ≈ 73,098).**

## A-002: Character limits and encoding (2026-12-13)

1. **Counting rule**: 47 CFR 10.430 states a maximum of 360 characters of alphanumeric text; how carriers count non-Latin characters is not specified in the text we read; we count user-perceived characters and also show UTF-16 code units. Text is NFC-normalized first; graphemes come from `Intl.Segmenter(undefined, { granularity: "grapheme" })`.
2. **GSM-7 table**: basic set and extension table from GSM 03.38 / 3GPP TS 23.038 (`src/core/limits/gsm.ts`). Extension characters (` ^ { } \ [ ~ ] | €`) count 2 septets. Any other character makes the message UCS-2, where length is UTF-16 code units.
3. **Radio estimate**: when more than half of the letters are Han, Hiragana, Katakana, Thai, Khmer, Lao or Myanmar, seconds = graphemes / 4; otherwise seconds = words / 2.5 (words split on whitespace). `measured` is rounded to 0.1 s. Radio truncation keeps whole words (75 words, or 120 graphemes for no-space scripts).
4. **SMS truncation**: the maximum for N segments is the single-segment size when N = 1, otherwise N x split size (GSM-7 306 septets, UCS-2 134 code units for N = 2), cut at a grapheme boundary.
5. **`smsSegments` in `CharCount`** is filled for every format (not only `sms`), so the Studio can always show it.

## A-004 / A-005 re-verification by Hari's Lane A session (2026-12-13, 00:50 ET)

1. **A-004**: `data/demo/alert.json` parses with `AlertDetailSchema`; the geometry is the real IEM storm-based polygon (MultiPolygon from the product's LAT...LON line); `composeSource` sentences are verbatim from the product text; `demoNote` is filled; NY only. Accepted.
2. **A-005 table availability**: re-downloaded `acsdt5y2024-b16001.dat` and counted geography prefixes: `010` nation (1), `040` state (52), `314` metro division (37), `330` CSA (184), `500` congressional district (440), `795` PUMA (2,486). No county or tract rows, so the spec's county split is impossible and the PUMA split is the finest available. Accepted.
3. **A-005 spot check**: re-downloaded `acsdt5y2024-c16001.dat`. Tracts `36081004300`, `36081005400`, `36081005900`: `pop5` (C16001 E001/M001) and Spanish LEP (E005/M005) match `tracts-36.geojson` exactly: `[1855,354]/[293,142]`, `[5242,744]/[524,296]`, `[3747,622]/[269,100]`.
4. **Census API note**: `api.census.gov` now redirects keyless requests to `missing_key.html`, so the build uses the official table-based summary files instead.
5. **Labeling fix (contract v2)**: the data was labeled `county_share_split` / `C16001+B16001_county_split`, which was inaccurate. Added `puma_share_split` and `C16001+B16001_puma_split` to the enums (additive), bumped `CONTRACT_VERSION` to 2, and relabeled `data/census/meta.json` and `scripts/census/build.ts`.

## A-006: Impact engine and impact routes (2026-12-13)

1. **Area ratio**: `turf.intersect` + `turf.area` (spherical) per tract, fraction clamped to [0, 1]. Accurate enough for an area ratio; replaces the earlier EPSG:5070 plan and avoids a projection dependency.
2. **MOE**: per unit `(fraction x moe)^2` summed, then square root. `lepOtherThanSpanish` MOE = sqrt(moeAll^2 + moeEs^2), an approximation. `lepNoFccTemplate` MOE = root-sum-square over non-FCC languages. Rounded to whole people at output only.
3. **Coverage warning**: the cartographic-boundary tract shapes exclude water, so the Ida polygon is only about 88% covered (harbor, rivers, sound) and gets "Polygon extends beyond the available Census data." This is literally true and kept as the spec says. (Wording superseded by A-018 fix below.)
4. **Demo alert source**: `/api/impact` reads `data/demo/alert.json` directly for `demo-ida-nyc-2021` (Lane A's own file) and uses Lane B's `getAlertDetail` for every other id.
5. **Caching**: tracts are parsed once per server instance; impact and units results are cached in memory by geometry.
6. **Timing (local, warm)**: uncached impact for the Ida polygon 1.40 s; units 1.55 s uncached, 0.03 s cached. Units payload is about 770 KB (2,383 tracts).
7. **Ida result**: 2,383 tracts, 1,167.65 km2; lepAll 1,819,122 (MOE 17,865), Spanish 889,757, other than Spanish 929,365, no FCC template 341,762 (template gap share 0.368). Matches the A-005 preliminary numbers from an independent implementation.
8. **Tests**: vitest aliases `server-only` to `tests/stubs/server-only.ts` so route tests can import server modules.

## A-007: Language content loader and /api/languages (2026-12-13)

1. **Per-item validation**: content files are validated item by item. An item that fails its schema (for example no source) is excluded and reported, instead of discarding the whole file. `count` in `/api/languages` is the raw number of items in the file; `sourced` is the number that passed validation (glossary: valid entries with `status: "sourced"`).
2. **`getGlossary`** returns every valid entry including `needsReview`; checks must use `sourcedEntries()` from `src/core/glossary` (AGENTS.md rule 11).
3. **No `server-only` in `src/core/languages`**: Lane B's harness runs under `tsx`, where the `server-only` package throws. The module uses `fs`, so it still cannot be bundled into the browser. The same rule will apply to `src/core/gate` and `src/core/llm`, which the harness also imports.
4. **Caching**: files are re-read only when their mtime changes, so new research files show up without a restart.
5. **`hasFccAnswerKey`**: base codes from `data/fcc/templates.json` (`zh-Hans` and `zh-Hant` count as `zh`); tolerant of an array or `{ templates }` shape in case B-004 changes the file.
6. **Contract v3** (additive): `HealthResponse.contentWarnings?: string[]` (spec A-007 step 2) and `sourceTextOrigin` gains `"headline+description"` (Lane B request 00:55).
7. **Result with Pranav's files at 01:05 ET**: bn negation 6/6, directions 6/6, glossary 19 total, 17 sourced, 2 needsReview; vi negation 4/4, directions 6/6, glossary 22 total, 21 sourced, 1 needsReview; must-preserve covers 10 alert types; 0 content warnings.

## A-008: Source and rule checks (2026-12-13)

1. **Negation is whole-word only.** Lane B suggested also counting Bengali words that END with an attached marker such as "নি". Not done: ordinary words end with those letters (পানি "water" is common in flood text), and counting them would hide a dropped "do not", which is the dangerous direction. With whole words only, an attached perfective "নি" can at worst cause a false "negation dropped", which fails the draft and sends it to a person. Prohibitions in alerts ("... করবেন না") use the separate word.
2. **Presence matching.** Latin-script languages: whole words. Other scripts: the last word of a term may carry an ending (Bengali case endings, e.g. বন্যা / বন্যার). This applies to glossary, hazard, direction and AM/PM words, never to negation.
3. **Longest trigger wins.** English triggers are matched as whole words in the source, longest first, without overlaps, so "Flash Flood" does not also demand the separate "flood" term.
4. **Times.** Parses "11:45 PM", "11 PM", "1130 PM" (NWS product style) and bare 24-hour "23:45". A candidate matches with 12-hour or 24-hour clock forms (colon, dot, "h" or compact). For a PM time the candidate needs a sourced PM word or the 24-hour form; an AM word on a PM time fails. With no sourced AM/PM words: warn, which makes the status needs_human.
5. **Numbers that are clock times** accept the same forms as the times check (so "23:45" satisfies "11:45 PM").
6. **Locations without facts**: capitalized names ending in County, Parish, Borough, City, Township, Town, Village, Island, Beach, Airport, Bridge or Metro (leading words like "Flash" or "For" stripped). With facts, the facts' locations are used. Nothing found: skip.
7. **Encoding**: newline allowed; other C0/C1 controls, U+200B, U+FEFF, U+2060, U+FFFD and unpaired surrogates fail. U+200C/U+200D are allowed for Indic scripts and Arabic script (Persian needs ZWNJ), otherwise they fail.
8. **Script**: fail under 60% matching letters; warn when fewer than 5 letters can be counted.
9. **decideStatus**: no model checks at all counts like a skipped model check (needs_human), so a rules-only run can never be passed_automated (must-fail case 8).
10. **Isomorphic**: `src/core/gate` has no fs, fetch or server-only, so the harness and the browser can import it.
11. **Smoke test with real content** (Ida composeSource, rough hand-written bn and vi drafts): the checks flagged a dropped second "do not" in the Bengali draft and a missing approved phrase in the Vietnamese draft; everything else passed.

## A-009: Gemini model layer (2026-12-13)

1. **SDK swap**: removed `@anthropic-ai/sdk`, added `@google/genai` 3.9.0 (TEAM.md O-1). Only `ai.models.generateContent` is used, behind a small injectable function so unit tests mock it.
2. **Model choice from the real ListModels output** (key on this project, 01:45 ET), probed with a tiny structured-output back-translation:
   - Pro models (`gemini-pro-latest`, `gemini-3.1-pro-preview`): 429 quota on this key, so not usable.
   - `gemini-2.5-pro` / `gemini-2.5-flash`: 404, retired for new users.
   - `gemini-3.8-flash`: correct, 35-47 s with default thinking, **13 s with thinkingLevel low**.
   - `gemini-3.7-flash` 30-48 s; `gemini-3.6-flash` and `gemini-flash-lite-latest` 503 (overloaded).
   - `gemini-3.5-flash-lite`: correct, 0.7-1.1 s.
   - **Generator = `gemini-3.5-flash-lite` (fast). Verifier/extractor/comparator = `gemini-3.8-flash` with thinkingLevel low (the strongest model this key can use).** This follows TEAM.md O-1: fast generator, strongest available verifier, different ids. Catching errors matters more than drafting speed: a weak draft is caught and retried by the gate, a weak verifier lets errors through. If pro quota appears later, set `GEMINI_VERIFIER_MODEL` (env only).
3. **Structured output instead of a tool call**: `responseMimeType: "application/json"` + `responseJsonSchema` from `z.toJSONSchema` (zod 4.6.7, `$schema` key dropped), then zod parse. The only prompt text change: "Return only the tool call." became "Return only the JSON object." (`PROMPT_VERSION = p1-2026-12-13`).
4. **Timeout 40 s, not 25 s**: the verifier model measured 13 s at best and 47 s at worst with default thinking; 25 s would time out real calls. `LLM_TIMEOUT_MS` overrides. One retry on network error, timeout, 429 or 5xx; one retry on invalid JSON or schema mismatch with the zod error appended. 4xx (other than 429) is not retried. Errors are scrubbed of the key (and any `AIza...` string).
5. **Budget guard** (13.4): `LIVE_GENERATION` default off, `MODEL_CHECKS` default on, `DAILY_MODEL_CALL_CAP` default 300 reset at UTC midnight, 20 calls / 10 min per first `x-forwarded-for` address. Every real attempt (including retries) consumes one call; cache hits consume none. Best-effort per instance, so the human must also set a spend cap on the Gemini key in Google AI Studio / Cloud billing.
6. **Cache** (13.5): in-memory LRU 500, key = sha256(model, prompt version, call name, temperature, system, user). `FileCache` for scripts.
7. **Smoke run (live, 01:57 ET, final roles)**: extractor (`gemini-3.8-flash`, 7.6 s) on the demo composeSource: hazard "FLASH FLOOD", actions seek higher ground, move, attempt to travel (negated), turn around, drive into flood water (negated), times "Until 1130 PM EDT", numbers "1130". Back-translation (14.2 s) of the FCC Vietnamese flash-flood sentence: "This is an extremely dangerous and life-threatening situation. You should not travel unless you are fleeing an area subject to flooding or under an evacuation order." with a negated "travel" action, no uncertainties. (An earlier run with flash-lite as verifier returned the back-translated hazard in Vietnamese; with 3.8-flash it is English.)
8. **Empty source text** is refused by `extractFacts` (otherwise the model returns empty facts, which would make every comparison trivially "match").

## A-010: Gate orchestration, compose, verify, tokens (2026-12-13)

1. **Layout**: `src/core/gate/model.ts` (runModelChecks, extractSourceFacts, deterministic fact_negation / fact_time / fact_numbers), `run.ts` (runGate), `compose.ts` (12.6 loop + A-017 FCC template translator). All isomorphic; the LLM client and content are passed in. Tokens live in `src/core/security/token.ts` (server-only, node:crypto HMAC-SHA256, timingSafeEqual). Route helpers in `src/app/api/_shared/gate-service.ts` (private folder, not a route).
2. **Skip reasons** (model rows): no key -> "model check unavailable (no API key)" (AGENTS.md wording); MODEL_CHECKS off -> "Model checks were not requested for this run."; facts not extracted -> "Model check could not run: the facts of the original alert could not be extracted."; call failed twice -> "Model check could not run." (11.4); daily cap -> the budget reason. Any skip makes the status needs_human (11.5 rule 3). A per-IP rate limit is the only error that escapes the gate: the routes answer 429.
3. **language_ok false**: back_translation fails and the other model rows are skipped ("the text could not be read as X"), since facts from an unreadable text mean nothing. Status is failed by rule 2.
4. **fact_negation**: spec rule (count of negated back actions >= source, and >= 1 if the source has one). The reason names the source prohibition with no negated counterpart, matching "attempt to travel" with a back "travel".
5. **fact_time** on the English back-translation: same rule as the rule-layer times check (clock present; a PM time must show PM or the 24-hour form; an explicit AM/PM flip fails).
6. **Compose loop**: feedback = every failed check's "label: reason" plus script/times warns. Stops at the first pass, on needs_human with a model skip, on cannot_fit (status needs_human, note = reason), after 3 attempts, or when the composer call fails (keeps the last gate). No draft (no key, no facts, no action in the source) returns an empty-candidate gate: source checks + char_limit + model rows skipped.
7. **Composer length**: sms and radio are turned into units a model can count: sms = 2 segments = 306 chars (Latin, GSM-7) or 134 (other scripts, UCS-2); radio = 75 words (2.5 words/s x 30 s), or 120 characters for scripts without spaces. The gate still measures the real limit.
8. **Tokens**: 13.1 payload exactly; `cs` counts non-skip rows. Missing VERIFY_SIGNING_SECRET: production refuses to sign; local dev uses a random per-process key.
9. **Demo precomputed serving**: `data/demo/compose/<lang>-<format>.json` (made in A-012). Rule rows are re-run on the stored text, source and model rows kept as stored, status re-decided, token re-signed. Until A-012 writes the files, demo compose with LIVE_GENERATION off returns 403 budget_exhausted.
10. **FCC translator (A-017)**: slots SENDING AGENCY = senderName, LOCATION = first 1-3 source locations (facts, else the place regex), TIME = the expiry phrase without "until", URL removed; gate once. Live result for vi on the Ida alert: **failed**, honestly: the official FCC Flash Flood Emergency template has no "move to higher ground" and no "turn around, don't drown", which this alert requires. Unsupported pairs (e.g. bn) return 400.
11. **Live acceptance (local, 02:05-02:20 ET)**: bn 360 passed_automated on attempt 1 (about 20 s, back-translation faithful). vi 360 passed on attempt 2 after attempt 1 failed hazard_term and glossary (the loop fed those reasons back). A seeded negation removal sent to /api/verify returned failed with "The original says DO NOT ATTEMPT TO TRAVEL; this text has 0 negation word(s) and needs 2." No key in the client bundle (grep of .next/static).
12. **Free-tier Gemini quota is the main risk**: gemini-3.8-flash (verifier) returns 429 after a burst of calls (per-minute limit; recovered after a few minutes) and its latency swings from 7 s to 66 s. The client waits 4 s before its one retry on 429/5xx. When the limit hits, the gate honestly returns needs_human. The B-009 live harness and the public demo need a paid tier on the key (human: Hari).

## A-011: UpdateLock and export (2026-12-13)

**A-011 UpdateLock and export (spec 13.2, 13.3).** The decision logic is pure and lives in `src/core/currency` with lookups and clock passed in. The routes connect it to Lane B's `getAlertDetail` (60 s cache, `NWS_USER_AGENT`) and a `GET /alerts/active` scan that sends the same User-Agent and uses Lane B's `referenceIds`. Field names come from B-003: `messageType`, `replacedBy` (full URL, kept as-is), `references` (matched as the bare urn or an `@id` URL ending in it). Live order follows 13.2: fetch fails or 404 -> unknown; Cancel -> cancelled; replacedBy or a newer active alert referencing the id -> updated; expires in the past -> expired; else current. If `/alerts/active` fails we cannot rule out an update, so the result is `unknown` unless the alert already shows cancelled, replaced or expired. `simulate`/`demoSimulation` are honored only for `demo-` ids. Export runs the 13.3 steps in order; the first failure returns 200 `ok:false`. Rule checks are re-run with `facts: null` (no model call at export); verified that the live-passed bn and vi Ida drafts give no rule failures either way. Tokens with no alert id are refused ("not linked to an NWS alert"). If a live alert's source cannot be loaded, export is refused with the 13.2 unknown reason. Refusals before step 6 carry a placeholder currency `unknown` ("not checked"). The body follows the 13.3 template exactly; the A-001 fixture's line breaks differ (Lane B's export view checks only that the header comes first). `record.modelIds.extractor` is null because the token does not carry it. Currency reasons for current/updated/cancelled/expired are new wording in `CURRENCY_REASONS` (Research may review). Built by a Lane A subagent in a worktree, reviewed and integrated by Lane A.

## A-014: County fallback and gap summary (2026-12-13)

**A-014 County fallback and gap summary.** Checked the ACS 2020-2024 5-year table-based summary files before parsing. B16001 has no county (050) or tract rows: its only summary levels are 010, 040, 314, 330, 500 and 795. C16001 has 3,222 county rows (`0500000US`: 50 states, DC and PR). The county fallback therefore uses the C16001 county groups directly. Groups that cover several languages are split into detailed languages using B16001 PUMA shares, weighted by each tract's C16001 group count (2020 Tract-to-PUMA relationship file). Connecticut's 9 planning regions have no tract match in the 2020 file, so they use Connecticut's state-level B16001 shares. Split MOE = group MOE × share; this is an approximation and is shown in `warnings`. Geometry: 2024 cartographic boundary counties at 1:20,000,000 (https://www2.census.gov/geo/tiger/GENZ2024/shp/cb_2024_us_county_20m.zip), with no extra simplification and precision 0.00001. Output: `data/census/counties-us.geojson` (3,222 counties, 2.72 MB). Routing:
- An area that touches only tract states uses tracts.
- An area that touches no tract state uses counties (`level: "county"`, warning "Lower precision: county-level estimate…").
- An area that touches both uses tracts in tract states and counties elsewhere. It is labeled `county` with a mixed warning, because ImpactResult has no "mixed" option.

`/api/gap-summary` covers active alerts that have an FCC WEA template type, have an area and are not a Cancel. Overlapping alert areas are counted once (per-unit union of intersections). Results are cached in memory for 10 minutes; `level` is tract, county, mixed or none; the route returns 503 `upstream_unavailable` when the NWS feed is offline. The C16001 population 5+ MOE carries the Census "controlled" annotation (-555555555) and is stored as 0. **Flag:** county loading keys off the `counties` block in meta.json. `countyFallback` stays `false` until Lane B pins `tests/nws/nws.test.ts`, which reads the real flag and expects "none" for Texas. Once that lands, Lane A flips it, and the alert list then shows `impactAvailable: "county"` outside NY. Built by a Lane A subagent and reviewed and integrated by Lane A.

## A-009 follow-up: Groq verifier (2026-12-13, approved by Svar and Hari, C-B-10)

**Why:** the Gemini free tier returned 429 after short bursts, and the `gemini-3.8-flash` verifier took 19-61 s per call. **Test:** we ran the spec 12.4 back-translation prompt on five cases plus the 12.5 comparator on the negation case:
- the official FCC Vietnamese text
- the same text with the negation removed
- a Bengali draft
- the Bengali draft with "high" changed to "low"
- the Bengali draft with "do not travel" changed to "travel"

We compared three Groq models listed by the real `/models` endpoint against `gemini-3.8-flash`. **Results:**
- `openai/gpt-oss-120b` (reasoning_effort low) returned valid strict-schema JSON every time. It reproduced all three errors literally ("Should move", "go to lower place", "Travel in flood-affected area") and kept "1130 PM EDT", and its comparator flagged the dropped negation. That matches Gemini, at 0.7-2.3 s per call instead of 19-61 s and with no 429s. Gemini returned 429 on 5 of 10 attempts.
- `qwen/qwen3.8-27b` failed the negation case: it ran out of tokens on the schema.
- `gpt-oss-20b` dropped a direction once.

**Decision:** the generator stays `gemini-3.5-flash-lite`. The verifier (extractor, back-translation, comparator) is `groq:openai/gpt-oss-120b` whenever `GROQ_API_KEY` is set. **How:**
- Model ids prefixed `groq:` go to Groq's OpenAI-compatible API over plain fetch, with no new dependency.
- They get the same zod parse, single retry, timeout, budget guard, cache and key scrubbing (`gsk_…` and `AIza…`).
- `LLM_GENERATOR_MODEL` and `LLM_VERIFIER_MODEL` override the `GEMINI_*` ids.

Drafting and checking now come from different vendors, which strengthens rule 5 (separate generator and verifier). **Bug fixed along the way:** 429 and 5xx errors were wrapped as "api" errors and never retried. They now get the single retry, and Groq's `retry-after` is honoured up to 20 s. **Limits:** on this key Groq allows 1,000 requests/day and 8,000 tokens/minute per model, so harness runs must be paced. **Caveat:** five cases is a small sample; the B-009 harness gives the measured rates. **Contract v4:** `HealthResponse.models {generator, verifier}` (optional) reports the ids the server would use right now, so the UI can show the real verifier. Built by a Lane A subagent and reviewed and integrated by Lane A.

## A-018 fix: coverage warning wording (2026-12-13)

A Lane B audit found that "Polygon extends beyond the available Census data." reads like uncounted people. The cartographic-boundary tract and county shapes exclude water, so most of the gap is harbor, rivers and sound. `outsideDataWarning(uncoveredPct, unitLabel)` in `src/core/geo/impact.ts` now reports the real uncovered share, rounded to a whole number ("Under 1%" if it rounds to 0): "About 12% of the warning area has no Census tract (often water; may also be outside the loaded states)." The unit label follows `ImpactResult.level` ("tract" or "county"). We have no water layer, so the text says "often water", never "is water". The 95% threshold is unchanged. Measured for `demo-ida-nyc-2021`: 12% uncovered (about 88% covered). That polygon reaches outside NY, so the result level is county and the warning says "county". The old `OUTSIDE_DATA_WARNING` constant was removed; no Lane B file imported it. Spec 13.1 item 8 still quotes the old text; the spec is human-owned and unchanged.

## A-016: Channel formats (2026-12-13)

**A-016: Channel formats.** Most of this was already in place before the task:
- **Formats:** the contract format union is `wea360 | wea90 | sms | radio | flyer` (`src/contracts/gate.ts`).
- **Limits:** `FORMAT_LIMITS` in `src/core/limits` uses the spec section 10 limits: 360 and 90 characters, 2 SMS segments, about 30 seconds of radio (estimated), and 600 characters for the flyer.
- **Gate:** `/api/compose` and `/api/verify` accept every format through `FormatSchema`. The gate's `char_limit` row measures `countText(text, format)` against that format's limit.
- **Token:** the payload already binds `f` (format), `h` (text hash), `a`/`av` (alert id and version), `l` (language) and `m` (mode).
- **Export:** 13.3 step 4 already refuses when `ExportRequest.channel !== token.f`. The reason is `EXPORT_REASONS.channel`: "This text was checked for a different format." This check runs before any source lookup or UpdateLock, and the export rule re-check uses the token's format.

So each channel variant is a separate gate run with its own token. To export both an SMS version and a 360 version, the user verifies each one.

**Flyer:** the spec defines a flyer limit of 600 characters, marked "Our choice: short enough for a one-page flyer in large type". We use that value. It is a design choice taken from the spec, not a sourced carrier or print limit, and we invented no other limit. The flyer runs every text rule check. The `encoding` row's SMS-capacity note is a non-blocking warn.

**Change made:** `composerLimit` sets the length target in the generator prompt. It gave every Latin-script language the GSM-7 SMS budget of 306 characters. Vietnamese diacritics, and Spanish á, í, ó and ú, are outside GSM 03.38, so those texts are sent as UCS-2, where 2 segments hold only 134 code units. When a language code is given, only English now gets 306 and every other language gets 134. This changes only the prompt. The gate always measures the real segment count.

**Tests:** `tests/core/channels.test.ts`, with the LLM mocked, covers:
- one token per format, with a payload that names that format
- four different tokens for the same text gated as wea360, sms, radio and flyer
- the full 5×5 cross-channel refusal matrix, including sms exported as wea360 and the reverse
- same-channel export succeeding for all five formats
- the per-format `char_limit` limits, units and failure wording
- `/api/verify` accepting every format

**Still pending:** the sms and radio precompute for the demo (A-012) needs model quota. Our hand-written test drafts for the real demo source and the `content/` vi data fit 2 UCS-2 segments or 90 characters only by dropping must-preserve items, and the gate failed them. Generated sms variants may therefore come out `failed` or `needs_human`. If they do, we show that result as measured.

## A-015: Zero-English households (B16002)

**Sources:** the same ACS 2020-2024 5-year table-based summary file folder as C16001 and B16001: `https://www2.census.gov/programs-surveys/acs/summary_file/2024/table-based-SF/data/5YRData/acsdt5y2024-b16002.dat` (68.7 MB, cached in the ignored `data/census/raw/` folder). Column meanings come from the table shells, `https://www2.census.gov/programs-surveys/acs/summary_file/2024/table-based-SF/documentation/ACS20245YR_Table_Shells.txt` (title "Detailed Household Language by Household Limited English Speaking Status", universe Households).

**Summary levels found (inspected in the real file before parsing):** B16002 has both tract (`1400000US`, 85,382 rows; 5,397 in New York) and county (`0500000US`, 3,222 rows; 62 in New York). It also has state, place, ZCTA and others. So unlike B16001, both levels are published directly and nothing is split or disaggregated: the household figures are the Census's own numbers. The summary file has `E` (estimate) and `M` (margin of error) columns, named `B16002_E001`, `B16002_M001`, and so on.

**Columns used:** `B16002_E001/M001` = all households (total). The "Limited English speaking household" lines are 004, 007, 010, 013, 016, 019, 022, 025, 028, 031, 034, 037, one under each language group (Spanish; French, Haitian, or Cajun; German or other West Germanic; Russian, Polish, or other Slavic; Other Indo-European; Korean; Chinese; Vietnamese; Tagalog; Other Asian and Pacific Island; Arabic; Other and unspecified). Line 002 (English only) has no limited child line, and the "Not a limited English speaking household" lines are not used. Census definition: a household where no one 14 or older speaks English only or speaks English "very well".

**Stored:** `hh: { total: [est, moe], limited: [est, moe] }` on every tract in `tracts-36.geojson` and every county in `counties-us.geojson`. `limited` is the sum of the 12 limited lines, shown as a total only, never per language. **MOE method:** the MOE of the sum is the square root of the sum of squared MOEs (the Census approximation for summed estimates, which ignores covariance; rounded to 2 decimals). In the impact engine the area-weighted sums use the same rule as the person counts (weight each unit by its area fraction, MOE root-sum-square). Census jam values (negative numbers such as -555555555) are read as 0 by the existing `parseNum`. **Gaps:** 14 of the 5,394 New York tracts have no B16002 row (all zero-population offshore water tracts in Suffolk County, `pop5` = 0). They get no `hh`; the engine treats a no-`hh` unit with zero population as adding nothing, but if any populated unit lacks `hh` the result's `households` is null with a warning, never a partial sum.

**Engine:** `ImpactResult.households` (existing contract, unchanged: `limitedEnglishHouseholds`, `totalHouseholds`, `table: "B16002"`, `note`) is now filled with the exact note "Households where no one 14 or older speaks English 'very well' (Census term: limited English speaking household). Language groups are broad in this table." County-level results are filled too (county rows exist). The demo polygon (`demo-ida-nyc-2021`, 2,385 units, mixed tract and county) gives 473,330 limited-English households (MOE 6,959) out of 3,399,651 (MOE 11,675).

**File size:** `tracts-36.geojson` 3,792,692 to 4,042,823 bytes (+250,131, +6.6%); `counties-us.geojson` 2,854,587 to 3,010,507 bytes (+155,920, +5.5%). **Check:** after rebuilding, each file with `hh` stripped and re-serialized is byte-identical to the previous committed file. `meta.json` only gains the B16002 source URLs and new sizes. `countyFallback` stays `false` (the build script sets it to true; Lane B pins it, see the note in `loadTracts.ts`).

## A-012: Demo precompute (2026-12-13)

**How:** `scripts/demo/precompute.ts` calls the real `/api/compose` and `/api/impact` route handlers for `demo-ida-nyc-2021` in live mode, so composeLoop and the model calls run exactly as in production. It strips tokens (the route re-signs when serving), records the date and model ids in `note`, and never edits model output. Run it with `tsx --conditions=react-server --env-file=<local env> scripts/demo/precompute.ts`. Each combo gets its own client key so the per-address limit (20 per 10 minutes) does not block an offline batch. Groq's 8,000 tokens/minute limit still returned 429s (shown as "Model check could not run" skips, so needs_human). Those combos were re-run 60-70 s apart; skips are not results. Languages: bn (demo) and vi; formats: wea360, wea90, sms, radio. Generator `gemini-3.5-flash-lite`, verifier and extractor `groq:openai/gpt-oss-120b`.

**Final served results (data/demo/compose/):**

| | wea360 | wea90 | sms | radio |
|---|---|---|---|---|
| bn | passed_automated (attempt 2) | failed | failed | passed_automated (attempt 3) |
| vi | failed | failed | failed | failed |

Per spec, every failed combo got one fresh run in a separate process (no cache replay), stored in `data/demo/compose/retry/`. All fresh runs also failed, with different text, so both are kept. **Findings that changed code during this task:**
1. **Groq reasoning level.** At reasoning `low`, Groq gpt-oss-120b ignored the 12.2 rule that "Turn around, don't drown" becomes {turn, around} + {drive, into flood water, negated}. It emitted {drown, negated} instead, and every draft then "missed" an action and "added" the flooded-road instruction. A probe of 2 runs each found `low` wrong 2/2 and `medium` right 2/2 (gpt-oss-20b medium also right 2/2), at about 2.0 s versus 1.5 s per call. The default Groq verifier reasoning is now `medium`.
2. **Hazard family.** The demo source says "FLASH FLOOD EMERGENCY" and also "an area subject to flooding". The rules required the general flood term even when the approved flash-flood term was present. A missing general hazard is now covered by a present hazard of the same family (head noun match, reusing `sameFamily`). A test shows a text with no hazard still fails.

**Honest observation:**
- The Groq comparator is strict on wording. It treats "move to high ground" as different from "seek higher ground", and Vietnamese "Quay lại" (turn around) back-translates to an added direction "back".
- Several vi failures are model rows like these. Earlier in the night the Gemini 3.8 verifier passed a vi wea360 draft on attempt 2.
- The 90-character and 2-segment SMS formats fail mostly on real rule checks: drafts drop "do not attempt to travel" or the location to fit.
- The B-009 harness is the measurement of false alarms; these 8 runs are not a rate.

The impact snapshot is in `data/demo/impact.json` (level county, A-014 mixed warning, A-015 households).

## A-012 follow-up and A-013 (local part), 2026-12-13

**Re-runs after the Lane B 04:50 audit.** Three served results had "could not run" model rows caused by Groq 429s: bn-sms, vi-sms and vi-wea360. They were re-run with a new `LLM_MIN_INTERVAL_MS=15000` (an optional minimum gap between real model calls; cache hits do not wait; the default is 0). Old files are in `data/demo/compose/superseded/`.
- **bn-sms:** now has all model rows real (failed on fact_protective_action and fact_hazard).
- **vi-sms:** still has 5 skips.
- **vi-wea360:** the re-run produced no draft (source extraction 429). The earlier 3-attempt result stays served, and the no-draft run is kept as `superseded/vi-wea360.no-draft-429.json`.

**Cause:** Groq's rate-limit headers showed `x-ratelimit-remaining-tokens: 8000` (a full per-minute budget), `remaining-requests: 885/1000` and a 429 of type `tokens` with `retry-after: 105`. That is the free tier's daily token cap on `openai/gpt-oss-120b`, which the headers do not show. `openai/gpt-oss-20b` has its own quota and answered normally. **Skip reasons:** "could not run" rows now say why. `MODEL_RATE_LIMITED_REASON` covers HTTP 429 and `MODEL_FAILED_REASON` covers no answer (timeout, error or incomplete output). Both add "This row is not counted as a pass." Stored precomputed rows keep the old wording.

**A-013, local part:**
- `/api/health` is fully real: `stubs: false` and `demoAlertId` from `DEMO_ALERT_ID`, no fixture spread.
- `/api/health` and `/api/languages` now return ApiError on any server error; every other route already did.
- A scan of the client bundle (`.next/static`) found no `AIza`/`gsk_`/`sk-ant-` patterns and no `GEMINI_API_KEY`, `GROQ_API_KEY` or `VERIFY_SIGNING_SECRET` names.
- Deploy acceptance (the full flow on the production URL, logged out) waits on H-1: Deployment Protection off and the production env vars set.

## Claude API checker (A-009 follow-up 2), 2026-12-13 08:40 ET

**Why:** Groq's free-tier daily token cap on `openai/gpt-oss-120b` is used up (see the A-012 follow-up), so the checker had no quota for B-009 or the live demo. Hari approved a paid Claude API key (~$100 budget).

**What:**
- New provider for model ids prefixed `claude:`, via `@anthropic-ai/sdk` 1.20.0 (new dependency, official SDK, `client.beta.messages.create`). Gemini stays the generator.
- When `ANTHROPIC_API_KEY` is set, the verifier defaults to `claude:claude-opus-5-5`. This wins over Groq; `LLM_VERIFIER_MODEL` still overrides it (e.g. `claude:claude-sonnet-5-5`, half the price).
- Request shape: structured output via `output_config.format` json_schema (schema from zod, with min/max/length keywords stripped and every object closed with `additionalProperties: false`; zod still validates the reply). No temperature (sampling params are rejected on the 5.5 models) and no thinking param (always on). `max_tokens` is at least 16,000 because thinking counts against it. `LLM_VERIFIER_THINKING` maps to `output_config.effort`; unset = API default (medium).
- Server-side refusal fallback is on (`betas: ["server-side-fallback-2026-07-01"]`, `fallbacks: "default"`). A refusal that still stands becomes a `blocked` error, so the row is "could not run", never a pass. A `max_tokens` cut-off goes to the usual one retry with the error appended.
- SDK retries are off (`maxRetries: 0`); our single retry on 429/5xx/network applies, honouring `retry-after` up to 20 s. `sk-ant-` keys are scrubbed from errors like the other providers.
- `CallJsonResult.model` still reports the requested model id, not a fallback model's id.
- **Cost estimate:** about 1,500 checker calls for B-009 plus the demo: ~$60 on Opus 5.5 ($4/$20 per M tokens), ~$30 on Sonnet 5.5.
- The limitation copy now names Claude as the checker, with the Groq fallback, and points to `/api/health` for the live model ids.
- **Not yet measured:** live latency and extraction quality on Claude. These need the key in the local env file; a smoke test and a paced precompute re-run follow.

## Claude checker model: Sonnet 5.5, 2026-12-13 09:05 ET

Hari chose `claude:claude-sonnet-5-5` as the default checker ($2/$10 per M tokens, about half the Opus 5.5 price; ~$30 for B-009 plus the demo). The request shape is unchanged and valid for Sonnet 5.5: no sampling params, no `thinking` field, `output_config` effort and json_schema, refusal fallback on. `LLM_VERIFIER_MODEL=claude:claude-opus-5-5` switches back to Opus.

## Claude smoke test, prompts p2, demo re-run on Claude, 2026-12-13 09:35 ET

**Smoke test (Sonnet 5.5):** a tiny call returned valid JSON in 1.7 s. A comparator call took 2.1 s: it flagged a changed protective action (match false) and matched the location (match true).

**First Claude re-run, prompts p1:** all 8 demo combos failed. Reading the reasons showed 3 false-alarm patterns caused by our source extraction rather than by the translations:
1. The Ida text says "Do not attempt to travel unless you are fleeing an area subject to flooding or under an evacuation order." p1 extraction dropped the exception (`{travel, null, true}`), so a translation that kept the exception was flagged as an added instruction.
2. The back-translation of the slogan "Turn around, don't drown" produced a `drown` action, which was flagged as added.
3. In "Emergency! Flash flood ...", the hazard was extracted as "flash flood", so the emergency level looked lost.

**Fix (PROMPT_VERSION p2-2026-12-13; the cache key changes, so old cached answers are not reused):**
- Extraction keeps exceptions and conditions in the action object.
- "Drown" is never an action.
- The hazard includes the alert level whenever the text states it.
- The comparator does not count an exception SOURCE also states, or a warning that only restates the danger, as an added instruction.

None of these loosen the protective-action, direction, location or negation rules.

**Second re-run, p2 (Gemini 3.5 flash-lite writes, Claude Sonnet 5.5 checks), now served:**

| Combo | Result |
| --- | --- |
| vi-wea360 | passed_automated |
| vi-radio | passed_automated |
| vi-wea90 | needs_human |
| vi-sms | failed (char_limit, glossary) |
| bn-wea360 | failed (fact_protective_action) |
| bn-wea90 | failed (fact_protective_action) |
| bn-sms | failed (fact_protective_action) |
| bn-radio | failed (fact_protective_action) |

The bn failures are mostly real: "turn around" dropped, "do not drive into flood water" reduced to "do not drive", and an exception garbled into "no instruction". One is strict: "or under an evacuation order" dropped. The Groq-checked p1 results are kept in `data/demo/compose/superseded/groq/`.

## R-B-3: TEAM.md O-1 provider order and quota fallback, 2026-12-13 10:00 ET

O-1 (human decision): Gemini writes, Groq checks, and Claude is the fallback when a primary runs out. This replaces my 08:40 "Claude wins over Groq" default.

**Model choice:**
- **Checker:** `groq:openai/gpt-oss-120b` when GROQ_API_KEY is set, else `claude:claude-sonnet-5-5` when ANTHROPIC_API_KEY is set, else Gemini.
- **Writer:** GEMINI_MODEL or the default.

**Fallback (only with ANTHROPIC_API_KEY, only for unpinned models):**
- A call that gets HTTP 429 from its primary goes straight to Claude. There is no wait and no second primary try, because Groq's daily-cap retry-after is 105 s.
- The checker falls back to Sonnet 5.5. The writer falls back to Opus 5.5, so writer and checker never share a model.
- The primary is then skipped for 10 minutes (`fallbackHoldMs`).
- Other errors (400, timeout, invalid output) do not fall back.

**Pins:**
- LLM_VERIFIER_MODEL / LLM_GENERATOR_MODEL pin one model with no fallback. B-009 pins `claude:claude-sonnet-5-5`, so its published miss rate comes from a single model; that behaviour is unchanged.

**Recording the model that answered:**
- `CallJsonResult.model` is now the model that answered.
- The gate records it in `modelIds.verifier` (from the back-translation and comparator results) and `modelIds.generator` (from the composer result).
- The extractor id uses the model currently serving the verifier.
- `/api/health` still shows the configured primaries.

**Production note:** Vercel currently pins `LLM_VERIFIER_MODEL=claude:claude-sonnet-5-5`, which matches the B-009 numbers. Removing that pin gives the O-1 default: Groq first, Claude on quota-out.
## A-018: R-B-4 items 1-2, deterministic hazard equivalence and per-fact match status (2026-12-13)

**Hazard (item 1).** `decideHazard` (src/core/gate/factMatch.ts) settles `fact_hazard` before the comparator's verdict counts. The level words (emergency, warning, watch, advisory) are compared as a set. Fail: a source level is missing or replaced ("flood warning" vs "flood watch", "flash flood emergency" vs "flash flood"), or both hazards are sourced glossary hazards of different families (flood vs tornado). Pass: equal after normalisation; two English terms of one sourced entry; a more specific sourced hazard of the same family (the `sameFamily` head-noun rule from the hazard_term check); or the candidate contains an approved rendering (target or variant) of the source hazard's entry and the back hazard shares its head noun (bn "হঠাৎ বন্যা" is a sourced flash_flood variant, so "sudden flood" passes in every format). Everything else, including a level word added on the back side ("emergency" -> "emergency warning", seen on bn-sms), stays with the model. No new synonyms: only content/glossary data and the existing head-noun rule are used. The model's verdict is kept in the row detail (`modelStatus`, `modelReason`).

**Per-fact status (item 2).** New optional `GateResult.factMatches` (contracts, additive; CONTRACT_VERSION not bumped here, the lead bumps once on merge). Times are exact when times.ts parses the same clock ("1130 PM EDT" = "11:30 PM EDT"); numbers are exact when their digits are equal. accepted_paraphrase needs the category's check to have passed. When the comparator did not run, non-exact facts show "mismatch" (not confirmed).

**10:15 ET merge note (Lane A lead):** the deterministic hazard verdict above is merged behind `DETERMINISTIC_HAZARD = false`. The B-009 numbers (9ded61f) were measured with the comparator deciding fact_hazard, and turning the rule on changes verdicts, so it needs a B-009 re-run. That is Lane B's call (R-A-5). Per-fact match status (`factMatches`) ships now; while the switch is off, its hazard entry follows the comparator.

## R-B-13, R-B-5 and contract v6, 2026-12-13 10:18 ET

- **R-B-13a:** `GateResult.factMatches` gives per-fact status: exact, accepted_paraphrase or mismatch.
- **R-B-13b:** contract v5. Units features get `level`; county features are clipped; `countLabel` added.
- **R-B-13c:** `GateResult.blockedBy` lists `{checkId, code}` per blocking check. It uses the same rules as decideStatus, and is recomputed when precomputed results are served.
- **Hazard switch:** the deterministic hazard verdict (R-B-4 item 1) is merged but switched off (`DETERMINISTIC_HAZARD = false`). It changes verdicts, and the B-009 numbers were measured without it (R-A-5 asks Lane B).
- **Disclosure:** R-B-4 item 3 (9fa5d94) changed the location rule after R-B-10. It only affects candidates that list counties instead of the source place name (the FCC template path). B-009 ran on its own checkout, so the run is unaffected. The served product differs from the measured gate only in that case.
- **R-B-5:** demo precompute run 2 at 10:18, for all 8 phone/radio combos plus vi and bn flyers. Same p2 prompts; checker pinned to `claude:claude-sonnet-5-5` (the B-009 checker); 1 s pacing.
  - Run 1 (09:35) is kept in `data/demo/compose/superseded/p2-run1/` with a comparison table.
  - The verdicts differ between runs because the writer is not deterministic. bn-wea360 and bn-radio failed in run 1 and passed in run 2.
  - Run 2 is served because it is the only complete run on the current code with the v6 fields. It was chosen before its outcome was known. Both runs stay public.
- `scripts/demo/precompute.ts` now includes the flyer format.

## Deterministic hazard verdict ON, 2026-12-13 10:27 ET

Hari lifted the R-B-10 freeze, since B-009 is done. `DETERMINISTIC_HAZARD = true`. I re-applied the rule offline to all 26 stored demo attempts, from their stored facts and text, with no model calls: 0 verdict changes (all exact "flash flood emergency"). So the served demo data is unchanged. B-009 (9ded61f) was measured with the comparator deciding fact_hazard. This differs from the shipped gate only where the glossary/hazard-family data settles the hazard.
