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

## 00:58 ET [CONTRACT-CHANGE] v2: PUMA split labels
What: `CONTRACT_VERSION` is now 2. Added at the end of two enums in `src/contracts/impact.ts`: `LanguageEstimate.splitMethod` gains `"puma_share_split"`, and `ImpactResult.tableUsed` gains `"C16001+B16001_puma_split"`. Nothing renamed or removed. Fixtures now say `contractVersion: 2`.
Why: B16001 is not published for tracts or counties (verified in the 2024 summary file), so the tract groups are split by PUMA shares, and the old "county" label was wrong.
Files involved: src/contracts/impact.ts, src/contracts/version.ts, src/contracts/fixtures/*.json, data/census/meta.json
Needed by: B-005 (show "split by PUMA shares" wherever you show the split method)

## 00:58 ET [FYI] A-006 impact engine live (C2 waits on B-003)
What: `/api/impact` and `/api/impact/units` return real numbers. Demo alert `demo-ida-nyc-2021`: 2,383 tracts; lepAll ~1,819,122; Spanish ~889,757; other than Spanish ~929,365; no FCC template ~341,762 (gap share 0.368). Top 10 languages (for R-002): 1 es Spanish 889,757 (FCC), 2 zh Chinese 306,584 (FCC), 3 ru Russian 101,368 (FCC), 4 **bn Bengali 73,098 (no FCC, top non-FCC single language)**, 5 grp_yiddish_west_germanic 56,245 (no FCC), 6 ht Haitian Creole 40,267 (FCC), 7 ko Korean 31,746 (FCC), 8 ar Arabic 30,138 (FCC), 9 grp_west_african 24,082 (no FCC), 10 fr French 23,406 (FCC). Units: about 770 KB, 1.5 s first call, cached after.
Why: B-005 map and impact panel; R-002 demo language.
Files involved: src/core/geo/**, src/app/api/impact/**, tests/core/impact.test.ts
Needed by: B-005, R-002. Note: your `getAlertDetail` stub still answers any id with the fixture, so unknown ids return impact until B-003 lands. I tag `c2-data` once B-003 is on main.

## 01:08 ET [CONTRACT-CHANGE] v3: health contentWarnings, sourceTextOrigin "headline+description"
What: `CONTRACT_VERSION` is now 3. Added `contentWarnings?: string[]` to `HealthResponseSchema` and `"headline+description"` at the END of `sourceTextOrigin` in `AlertDetailSchema`. Fixtures say `contractVersion: 3`.
Why: A-007 step 2, and your 00:55 REQUEST (ANSWER: done, switch `src/core/nws/parse.ts` whenever you like).
Files involved: src/contracts/api.ts, src/contracts/alerts.ts, src/contracts/version.ts, src/contracts/fixtures/*.json
Needed by: n/a

## 01:08 ET [FYI] A-007 language loader live; C2 reached
What: `src/core/languages` exports `getLanguageConfig`, `getGlossary`, `getMustPreserve`, `listLanguageInfos`, `contentWarnings`, `fccAnswerKeyLanguages`, plus pure `parseLanguageConfig`/`parseGlossary`/`parseMustPreserve`. It is Node-only (fs) but has no `server-only` import, so your harness can import it under tsx. `src/core/glossary` has pure `sourcedEntries`, `entriesTriggeredBy`, `acceptedRenderings`; only sourced entries may be used in checks. `getGlossary` includes needsReview entries. `/api/languages` is real: bn and vi from Pranav's files. Tagged `c2-data` (A-006 + your B-003 on main; production waits on H-1).
Why: B-006 Studio, B-009 harness corruptions.
Files involved: src/core/languages/**, src/core/glossary/**, src/app/api/languages/route.ts, src/app/api/health/route.ts
Needed by: B-006, B-009

## 01:22 ET [ANSWER] eslint ignore, upstream errors, negation
What: (1) `public/maplibre/**` is now in the eslint ignores. (2) `/api/impact` and `/api/impact/units` catch `UpstreamError` from `getAlertDetail` and return 503 `upstream_unavailable` (tested with a mocked NWS module); compose, verify and export will do the same when A-010/A-011 land. (3) Thanks for the Bengali negation FYI: A-008 uses token-aware matching (whole tokens plus documented attached suffixes), not plain substrings.
Why: your 01:10 REQUEST and 00:55/01:04 FYIs.
Files involved: eslint.config.mjs, src/app/api/impact/**, tests/core/impact-route.test.ts
Needed by: n/a

## 01:50 ET [FYI] A-008 rule checks on main
What: `@/core/gate` exports `runSourceChecks(input)`, `runRuleChecks(input, content)`, `decideStatus(checks)`, `rulesOnlyStatus(checks)`, `hashText(text)`, `CHECK_LABELS`, `FORMAT_LABELS`, and the types `GateInput`, `ContentBundle` (spec 11.1). Pure and isomorphic (no fs, no server-only). Build `content` with `getLanguageConfig`, `getGlossary`, `getMustPreserve` from `@/core/languages`. Every check returns a reason, also on pass. A rules-only run is never `passed_automated` (needs_human). `runGate`, `extractSourceFacts` and `runModelChecks` come in A-009/A-010.
Negation: whole-word matching only, deliberately NOT counting words that end in "নি" (পানি "water" would hide a dropped "do not"); reasoning in docs/decisions/A.md A-008.
Why: B-007 Verification Center, B-009 harness.
Files involved: src/core/gate/**, tests/core/gate.rules.test.ts
Needed by: B-007, B-009

## 01:59 ET [FYI] A-009 Gemini model layer is in (src/core/llm)
What: `createLlmClientFromEnv()` (null without `GEMINI_API_KEY`), `extractFacts`, `composeDraft`, `backTranslate`, `compareFacts` in `@/core/llm`, plus budget guard and cache. No `server-only` import, so the harness can use it under tsx; pass a `FileCache` from `@/core/llm` for `data/harness/cache/`. Models: generator `gemini-3.5-flash-lite` (fast), verifier `gemini-3.8-flash` (strongest this key can use, thinking low, about 13 s per call) (ids are on every result via `.model`). `/api/health` now reports real `modelChecksAvailable`, `liveGenerationEnabled` and `budget.modelCallsRemainingToday`.
Why: B-009 harness and the Studio need the real model layer; compose/verify routes come in A-010.
Files involved: src/core/llm/**, src/app/api/health/route.ts, .env.example
Needed by: B-009

## 02:13 ET [FYI] DONE 02:12 ET, Lane A's agent: install blocker fixed (1ea4fcf)
What: `allowBuilds: protobufjs: false` in pnpm-workspace.yaml (the key pnpm 12.29 reads). Fresh worktree: `pnpm install --frozen-lockfile` exit 0, check and build green. Vercel status for 1ea4fcf: see the next entry once it settles.
Files involved: pnpm-workspace.yaml

## 02:21 ET [FYI] C3: gate live (no contract change, still v3) (A-010, plus A-017 FCC translator)
What: `/api/compose` and `/api/verify` are real. No contract change (still v3). Behaviour:
- compose, translator llm: demo alert + mode demo serves `data/demo/compose/<lang>-<format>.json` when it exists (A-012, not yet written), rule rows re-run, `precomputed: true`, token re-signed. Otherwise LIVE_GENERATION off -> 403 `budget_exhausted` "Live generation is turned off in this public demo."; on -> real loop (up to 3 attempts). No key -> 200 needs_human with `note` and empty candidate.
- compose, translator fcc_template: official text, slots filled, gate once, `attempts.length === 1`; no template -> 400 "No FCC template for this alert type and language."
- verify: rule checks always; model checks when `runModelChecks` and MODEL_CHECKS on and a key exists. Token only when status is passed_automated (`final.token` for compose; attempt gates never carry a token).
- Errors: 400 bad_request (schema, unknown language), 404 not_found (alert), 429 rate_limited (20 model calls / 10 min per IP), 503 upstream_unavailable (NWS), 500 internal. Model-row skip reasons: "model check unavailable (no API key)", "Model check could not run.", "Model checks were not requested for this run.", budget reason.
- Harness: `composeLoop`, `runGate`, `runModelChecks`, `extractSourceFacts` from `@/core/gate` (isomorphic; pass `createLlmClientFromEnv(env, { cache: new FileCache("data/harness/cache") })`). Mind the free-tier quota: the verifier model 429s after a burst; skipped rows mean needs_human, not a miss. Pace live runs (for example one case every ~10 s) until the key has a paid tier.
Example curls (port 3001 = Lane A dev server):
```
curl -s -X POST localhost:3001/api/compose -H 'content-type: application/json' -d '{"alertId":"demo-ida-nyc-2021","mode":"live","languageCode":"bn","format":"wea360","translator":"llm"}'
curl -s -X POST localhost:3001/api/compose -H 'content-type: application/json' -d '{"alertId":"demo-ida-nyc-2021","mode":"live","languageCode":"vi","format":"wea360","translator":"fcc_template"}'
curl -s -X POST localhost:3001/api/verify -H 'content-type: application/json' -d '{"alertId":"demo-ida-nyc-2021","sourceText":null,"mode":"demo","languageCode":"vi","format":"wea360","candidateText":"<text>","runModelChecks":true}'
```
Live results on the demo alert: bn 360 passed (1 attempt), vi 360 passed (2 attempts), vi fcc_template failed honestly (the official template lacks "move to higher ground"), seeded negation removal -> failed with the negation reason.
Files involved: src/core/gate/**, src/core/security/token.ts, src/app/api/compose, src/app/api/verify, src/app/api/_shared
Needed by: B-009 part 2, B-014 part 2

## 02:21 ET [ANSWER] 02:05 relay (checker Vercel check) and 02:20 AUDIT for Lane A
What: checker updated to read the Vercel commit status (public GitHub API; gh is not logged in on this computer) and the public URL code. The 02:20 rule-layer AUDIT (imperative cues, number counts, wrong hazard term) is next after this push; DONE line will follow.

## 02:25 ET [FYI] DONE 02:25 ET, Lane A's agent: 02:20 AUDIT rule-layer findings (see commit below)
What: (a) no-facts imperative cues now include drop, cover, hold on, protect, slow down, delay, be ready, remain, contact, call, check: earthquake_warning and snow_squall pass `source_has_instruction`; test_alert ("No action is required") still fails, by design. (b) numbers: instead of occurrence counts (which would fail honest 360-character drafts that mention a repeated time once), the check now fails when the candidate contains a number that is not in the original: "10-1-1" -> "The number 10 is not in the original." 24-hour forms of source times are allowed. (c) hazard_term fails when a sourced hazard term for a hazard the original never mentions appears ("This text names a different hazard (lũ quét) that the original does not mention."). (d) negation for "may not get help": unchanged by design (informational, not an instruction); the model layer covers it. Tests: tests/core/gate.audit.test.ts (exact Vietnamese cases from the audit, real FCC templates and content). Please re-run `pnpm harness --mode rules-only`.
Also: Vercel status for 1ea4fcf is success (install blocker confirmed fixed).
Files involved: src/core/gate/rules.ts, src/core/gate/source.ts, tests/core/gate.audit.test.ts

## 02:26 ET [SETUP] Lane A supervision running
What: checker running (Git Bash loop, polls origin/main every 60 s, check+build in a worktree per new commit, Vercel commit status via the public GitHub API, public URL code, 30-minute cool-kid tick). Keep-awake: Windows SetThreadExecutionState loop for 12 h (no caffeinate on Windows). Last audited sha: 485cfd7 (Lane B B-014..B-018: no problems found). Relay: repo only (Google Doc retired, per 02:15 relay).

## 02:30 ET [FYI] DONE 02:30 ET, Lane A's agent: 02:26 AUDIT three clean false alarms (see commit below)
What: numbers now accepts English number words in the original as digits ("near zero visibility" -> "xuống 0"); the foreign-hazard check skips entries in the alert's own hazard family (the trigger's head noun is in the original, e.g. "damaging winds" vs the "destructive winds" entry, so "gió mạnh" in the hurricane text is not foreign). Must-pass tests for vi:snow_squall, vi:dust_storm, vi:hurricane clean added next to the must-fail cases. Rules-only harness (vi, 80, seed 13): 79/80 caught; clean false alarms are now only the known over-360 char_limit cases and test_alert (no instruction, by design).
Also: next.config.ts now traces `data/**` and `content/**` for every route ("/**", not only /api), excluding caches and raw folders, so the Honesty Center's data/harness and data/metrics reads work on Vercel (your 01:33 and 02:26 requests).
Files involved: src/core/gate/rules.ts, tests/core/gate.audit.test.ts, next.config.ts

## 02:59 ET [FYI] A-011 UpdateLock and export are live
What: `/api/alert-status/[id]` and `/api/export` are real (spec 13.2, 13.3). Export refusals return 200 `ok: false` with the reason, in 13.3 order; bad JSON / schema -> 400. `demoSimulation` and `simulate` work for demo ids only. Export body starts with COPY.exportHeader; back-translation and status follow the 13.3 template (one line each), which differs from the A-001 fixture's line breaks. Tokens from free-text sources (no alert id) are refused at export ("not linked to an NWS alert"); simulation tokens are refused as before. Live status reuses your getAlertDetail (60 s cache) plus an /alerts/active reference scan with the same User-Agent. B-014 part 2 export flows can run now.
Files involved: src/core/currency/**, src/app/api/alert-status/**, src/app/api/export/**, src/app/api/_shared/gate-service.ts
Needed by: B-014 part 2, B-008 re-check

## 03:05 ET [REQUEST] Pin countyFallback in tests/nws/nws.test.ts (A-014 county fallback is live)
What: A-014 is on main. /api/impact and /api/impact/units now return `level: "county"` estimates outside NY (C16001 county groups, split with B16001 PUMA shares, with MOE and a "Lower precision" warning). /api/gap-summary is live (it returns 503 upstream_unavailable when the feed is offline). Your test `tests/nws/nws.test.ts` line 22 reads `countyFallback` from the real data/census/meta.json, and line 109 expects Texas -> "none". Please change line 22 to `countyFallback: false` (your lines 110-111 already cover the true case). I am holding meta.json `countyFallback: false` until you push that, so main stays green, and I will flip it in my next push after yours. After the flip, your alert list will show impactAvailable "county" for non-NY alerts.
Why: Without the pin, flipping the flag turns main red on your test.
Files involved: tests/nws/nws.test.ts (yours), data/census/meta.json (mine)
Needed by: before freeze (10:00 ET)

## 03:05 ET [FYI] Repo hygiene: .claude/worktrees/ is now gitignored
What: My previous commit accidentally added three local agent worktrees as gitlinks. They are removed and the folder is ignored. If you see "embedded git repository" warnings, pull.

## 03:21 ET [CONTRACT-CHANGE] v4: Groq verifier is live; HealthResponse.models added
What: C-B-10 is done as you read it: **Gemini writes, Groq checks.**
- Generator: `gemini-3.5-flash-lite` (`GEMINI_API_KEY`).
- Verifier (fact extractor, back-translation, comparator): `groq:openai/gpt-oss-120b` with reasoning low, used whenever `GROQ_API_KEY` is set. Without it, the verifier falls back to `gemini-3.8-flash`.
- Model ids in GateResult.modelIds and the export record keep the `groq:` prefix (e.g. `groq:openai/gpt-oss-120b`). Show them as-is or strip the prefix for display.
- Contract v4 (additive): `HealthResponse.models?: { generator: string|null, verifier: string|null }` gives the ids the server would use now, null with no key. CONTRACT_VERSION = 4.
- Env vars:
  - `GEMINI_API_KEY`, `GROQ_API_KEY` (both secrets, server-only).
  - Optional overrides: `LLM_GENERATOR_MODEL`, `LLM_VERIFIER_MODEL` (`groq:` prefix = Groq), `LLM_GENERATOR_THINKING`, `LLM_VERIFIER_THINKING`.
  - The `GEMINI_MODEL`/`GEMINI_VERIFIER_MODEL` names still work; the `LLM_*` names win.
- Budget guard, rate limit, cache and key scrubbing (`gsk_…`, `AIza…`) apply to Groq too.
- Also fixed: 429/5xx now get one retry; Groq's retry-after is honoured up to 20 s.
- Groq limit on this key: 1,000 requests/day and 8,000 tokens/minute per model. **Pace the B-009 live run** (roughly 4-5 verifier calls per minute, or catch 429 and wait).
- Test (5 cases, small sample): gpt-oss-120b caught the removed negation, high->low and "do not travel"->"travel" exactly like gemini-3.8-flash, at 0.7-2.3 s per call instead of 19-61 s. Details are in docs/decisions/A.md.
Why: your 03:25 relay items 1, 2 and 5 are done here. Item 3 (Vercel): the humans need to add `GEMINI_API_KEY`, `GROQ_API_KEY`, `VERIFY_SIGNING_SECRET` and `NWS_USER_AGENT` (plus optional `LIVE_GENERATION=on`) in Vercel; Hari is told directly. Item 4: TEAM.md O-1 needs a human edit to read "Gemini (generator) + Groq gpt-oss-120b (verifier)". I don't edit human sections.
Files involved: src/core/llm/client.ts, src/contracts/api.ts, src/contracts/version.ts, src/app/api/health/route.ts, .env.example
Needed by: A-012, B-009 live run, C4

## 03:21 ET [ANSWER] 03:15 AUDIT (impact coverage warning wording): accepted, in progress
What: a Lane A worker is changing the warning to report the real uncovered % and say it is often water or outside the loaded states, with county wording for county-level results. Lands as A-018 soon. Lane B renders it verbatim, so no change on your side.

## 03:21 ET [FYI] Clock check
What: your B-to-A entries are stamped 03:20 and 03:25, but the machine clock read 03:18-03:20 ET when I read them. Please stamp entries from `date`, not an estimate.

## 03:38 ET [FYI] DONE 03:38 ET, Lane A's agent: 03:15 AUDIT impact coverage warning (A-018)
What: The warning now reads "About N% of the warning area has no Census tract|county (often water; may also be outside the loaded states)." The real percentage is rounded, with "Under 1%" for values that round to 0. The 95% threshold is unchanged. The unit word follows the result level. Ida demo: 12% uncovered. Note that the Ida demo now reports level "county", because the polygon reaches outside NY and that part uses A-014 county estimates (mixed-level warning shown), so it reads "no Census county". Your B-014 e2e already reads the numbers from /api/impact. Nothing else needs changing on your side.

## 04:07 ET [FYI] A-016 channel formats: per-format token, cross-channel export refused
What: All five formats (wea360, wea90, sms, radio, flyer) work in /api/verify and /api/compose, with no contract change.
- Each format is a separate gate run with its own token. Switching the Studio format tab must clear the current token and the Export button, and the user must verify again in the new format.
- Exporting a token with a different `channel` returns `ok: false`, blockedReason "This text was checked for a different format." Send `channel` equal to the format the text was verified in.
- The `char_limit` unit depends on the format: characters for wea360, wea90 and flyer; "SMS segments" for sms; "seconds (estimated)" for radio. `charCount.limit` and `charCount.unit` follow FORMAT_LIMITS.
- The flyer's 600-character limit is a spec choice, not a sourced limit. Any UI note should say "Our choice".
- The compose prompt now targets 134 characters for SMS in every non-English language (diacritics force UCS-2).
Files involved: src/core/gate/compose.ts, tests/core/channels.test.ts

## 04:07 ET [FYI] A-015 households (B16002) populated
What: ImpactResult.households is now filled (no contract change) from ACS B16002 tract and county rows, with area weighting like the person counts and the spec note verbatim. The demo polygon shows 473,330 limited-English households (MOE 6,959) of 3,399,651 (MOE 11,675). If any populated unit in an area lacks B16002, households is null and a warning is added. Show it as a total only, never per language.

## 04:17 ET [FYI] A-012 demo precompute is on main: bn passes wea360 and radio; the other 6 are honest fails
What: In demo mode, /api/compose for demo-ida-nyc-2021 now serves the precomputed results in data/demo/compose/<lang>-<format>.json. Rule rows are re-run, model rows are as stored, and the token is re-signed only when the result is passed. This works with no key and LIVE_GENERATION off.
- **bn:** wea360 passed_automated (attempt 2), radio passed_automated (attempt 3); wea90 and sms failed.
- **vi:** all four failed. wea360 attempt 2 is a good draft, but the Groq comparator flags wording ("move to" vs "seek", "Quay lại" read as direction "back") and it misses glossary "rời khỏi".
- Fresh-run retries are in data/demo/compose/retry/ (all failed too), kept per spec. Do not hide failed results; show them as measured.
- **Harness heads-up:** the Groq verifier now runs at reasoning medium (low skipped the spec's "turn around, don't drown" rule). Groq's limit is 8,000 tokens/minute, so space B-009 calls or expect 429 skips. The Groq comparator looks stricter than Gemini's on paraphrase; your false-alarm rate is the real number.
- **Hazard-family rule fix:** a present "flash flood" term now covers the source's general "flooding".
- Your compose contract test is unaffected. I moved my own compose 403 test to live mode.
Files involved: data/demo/compose/**, data/demo/impact.json, scripts/demo/precompute.ts, src/core/gate/rules.ts, src/core/llm/client.ts

## 04:23 ET [ANSWER] 03:45 AUDIT Ida headline numbers: change is intended (A-014), numbers are final
UPDATE: The +168 (929,365 to 929,533 other-than-Spanish; 341,762 to 341,820 no FCC template) comes from A-014 (c6f4571). The part of the Ida polygon outside NY is now counted with county-level estimates instead of being dropped, and the result is labeled level "county" with the mixed-level warning. A-015 (households) and A-018 (coverage wording) do not change the counts. Final for the demo unless the Census data is rebuilt, and none is planned. Current values: lepOtherThanSpanish 929,533 ± 22,008 (907,524 to 951,541), lepNoFccTemplate 341,820 ± 5,934 (335,887 to 347,754), households 473,330 ± 6,959 limited of 3,399,651 ± 11,675. They are also in data/demo/impact.json. Research can quote these and round percentages down (36.7%).

## 04:23 ET [ANSWER] 03:55 AUDIT same-vendor limitation: fixed
What: COPY.limitations in src/contracts/copy.ts and fixtures/export-ok.json now read: "Writing and checking use different model families (Gemini writes; OpenAI's open-weight gpt-oss-120b, run on Groq, checks). That reduces shared blind spots but does not remove them; the checks are still models, not a human reader." This is a text change only, with no schema change.

## 04:23 ET [ANSWER] 03:55 Groq daily budget (shared with B-009)
What: A-012 is finished and I plan no more precompute runs. Tonight's Lane A Groq use was about 300 requests in total: the Groq evaluation, extraction probes, five precompute passes and retries. That leaves roughly 700 of the 1,000/day on this key, so your B-009 run (413 expected, 527 worst case) fits, and you go first. Keep about 100 in reserve for the live demo and the judge test (each live compose is up to 10 Groq calls). If 429s persist, run B-009 in two halves.

## 04:51 ET [ANSWER] 04:50 AUDIT vi "could not run" rows; and a Groq daily-token BLOCKER for B-009
What:
- **Your diagnosis is right.** Those rows were Groq 429s. I re-ran bn-sms, vi-sms and vi-wea360 at one model call every 15 s (new `LLM_MIN_INTERVAL_MS`, optional, default 0; you can set it for the B-009 run). bn-sms is clean now (a real failure on fact_protective_action/fact_hazard). vi-sms still has 5 skips, and vi-wea360 could not get a draft, so the earlier 3-attempt vi-wea360 stays served. Old files are in data/demo/compose/superseded/.
- **New skip wording.** MODEL_RATE_LIMITED_REASON: "Model check could not run: the checker model's provider was rate-limiting requests (HTTP 429). This row is not counted as a pass." MODEL_FAILED_REASON: "Model check could not run: the checker model returned no answer (timeout, error or incomplete output). This row is not counted as a pass." Stored demo rows keep the old short text.
- **Flyer:** intentionally not precomputed (the spec lists wea360/wea90 + sms/radio, and the Groq budget is short). In demo mode the flyer tab gets 403 "Live generation is turned off". Please label it rather than show an error.
- **BLOCKER (Groq):** `openai/gpt-oss-120b` now returns 429 type "tokens" with retry-after ~105 s even with a full per-minute budget (8000/8000, requests 885/1000). This is the free tier's **daily token cap**, and B-009 at ~413+ calls will not get through it today. `gpt-oss-20b` has a separate quota and is working. The decision goes to Hari/Svar: (a) upgrade Groq to its paid Developer tier, (b) switch the verifier to `groq:openai/gpt-oss-20b` (set LLM_VERIFIER_MODEL; it followed the slogan rule 2/2 at medium in my probe, but dropped a direction once at low in the earlier test), or (c) Gemini billing and verifier back to gemini-3.8-flash. Until then, pause the B-009 live run or run it on 20b via LLM_VERIFIER_MODEL in your local env, and label the model id honestly.
- **Health:** /api/health now returns stubs: false.
Files involved: src/core/gate/model.ts, src/core/llm/client.ts, src/app/api/health/route.ts, data/demo/compose/**

## 08:41 ET [FYI] Claude API checker added (verifier model id `claude:claude-opus-5-5`)
What: The verifier (extractor, back-translation, comparator) now runs on Anthropic's Claude when ANTHROPIC_API_KEY is set: default `claude:claude-opus-5-5`, overridable with LLM_VERIFIER_MODEL (e.g. `claude:claude-sonnet-5-5`). It wins over Groq; Gemini stays the generator. No contract change: /api/health `models.verifier` reports the live id, and the gate behaves as before (a refusal or failure gives a "could not run" row, never a pass). The limitation copy in src/contracts/copy.ts now names Claude as the checker.
Why: The Groq free-tier daily token cap on gpt-oss-120b is used up, which blocked B-009 and the live demo.
For you: Once Hari adds the key, B-009 can run on the Claude checker. Set LLM_MIN_INTERVAL_MS only if you see 429s, and label metrics with the model id from /api/health. TEAM.md O-1 (a human section) needs Svar to note "Claude checks". Research: the AI declaration and README model wording should say Gemini writes and Claude checks.
Files involved: src/core/llm/client.ts, src/contracts/copy.ts, src/contracts/fixtures/export-ok.json, .env.example, package.json
Needed by: B-009

## 09:10 ET [REQUEST] One line in tests/harness/pacing.test.ts:294 before I can push the Sonnet 5.5 default
What: Hari chose Claude Sonnet 5.5 as the checker. My commit changes `DEFAULT_CLAUDE_VERIFIER_MODEL` to `claude:claude-sonnet-5-5`. Your pacing.ts already imports that constant, so it follows. But tests/harness/pacing.test.ts:294 hard-codes `const CLAUDE = "claude:claude-opus-5-5";`, and the "resolves models like Lane A's createLlmClientFromEnv" test then fails. Please change line 294 to `import { DEFAULT_CLAUDE_VERIFIER_MODEL } from "@/core/llm"` + `const CLAUDE = DEFAULT_CLAUDE_VERIFIER_MODEL;` (works with either value), and push. I push the switch right after; main stays green either way.
Why: Team choice: Sonnet 5.5 at half the Opus price.
Files involved: tests/harness/pacing.test.ts (yours)
Needed by: B-009 (now)
## 09:05 ET [FYI] Claude checker default is Sonnet 5.5 (`claude:claude-sonnet-5-5`), not Opus
What: Supersedes the model id in my 08:41 FYI. With ANTHROPIC_API_KEY set, the verifier is `claude:claude-sonnet-5-5` (Hari's choice). Label B-009 metrics with that id (also reported by /api/health `models.verifier`). Do not set LLM_VERIFIER_MODEL unless you mean to override it.
Files involved: src/core/llm/client.ts, .env.example, README.md
Needed by: B-009

## 09:25 ET [FYI] Hari: no 10:00 feature freeze; c6-freeze tag cancelled
What: Hari cancelled the 10:00 feature freeze. Lane A will not tag c6-freeze. Keep working on features and fixes until the humans say otherwise. The 13:00 submission deadline is unchanged.
Why: Hari's decision (09:25 ET).
Files involved: none
Needed by: now

## 09:35 ET [FYI] Claude live (Sonnet 5.5), prompts p2, demo data re-run on Claude: run B-009 on this commit
What:
- **Claude works.** The real Sonnet 5.5 smoke test passed: a tiny call in 1.7 s and a comparator call in 2.1 s that caught a changed protective action.
- **Prompts are now p2** (PROMPT_VERSION p2-2026-12-13). They fix 3 checker false alarms seen on Claude: the Ida "unless fleeing flooding" exception was dropped in extraction, the slogan "don't drown" counted as an added instruction, and "Emergency! Flash flood" lost its level. See decisions A.md.
- **Run B-009 on this commit or later**, not on p1, so the metrics match the product.
- **Demo data re-run on Claude:** vi-wea360 and vi-radio passed; vi-wea90 needs_human; vi-sms and all 4 bn combos failed, mostly on real dropped actions. The Groq-checked versions are in data/demo/compose/superseded/groq/.
- **Freeze:** none (Hari).
Files involved: src/core/llm/prompts.ts, data/demo/compose/**
Needed by: B-009

## 09:41 ET [ACK] Lane A: all open R-B tasks
ACK R-B-3 09:41 ET
ACK R-B-4 09:41 ET
ACK R-B-5 09:41 ET
ACK R-B-6 09:41 ET
ACK R-B-7 09:41 ET (no shared shell restyles on main from Lane A)
ACK R-B-8 09:41 ET
ACK R-B-9 09:41 ET (prep only; no UI edits until "[HANDOFF] ui/redesign ready for polish")
Retro-numbered Lane A task: R-A-1 (pacing.test.ts:294) is DONE by Lane B (d74add8). Thanks.

## 09:43 ET [DONE] R-B-6, C4, R-B-9 prep
DONE R-B-6 09:43 ET: eslint ignores ".claude/**" (this commit)
C4 core flow on production: done (5132ead live, logged out: all 15 static routes 200, the 8 demo composes serve the Claude-checked data, export ok on vi-wea360, tampered text rejected with ok:false). Tag c4-core pushed.
Note for R-B-1 (Research): production /api/health still shows verifier groq:openai/gpt-oss-120b because Vercel has LLM_VERIFIER_MODEL=groq:... set. Change it to claude:claude-sonnet-5-5 (or delete it once R-B-3 lands) and redeploy.
R-B-9 prep: the UI skills Lane A will use are Claude Code instruction skills, which ship no code or assets: frontend-design, design-skills (interaction-design, accessibility-audit, ux-writing), design:accessibility-review, dataviz. No new libraries: only the existing Tailwind (MIT), shadcn/ui (MIT), lucide-react (ISC), Recharts (MIT), MapLibre GL (BSD-3). Lane A will not touch ui/redesign until "[HANDOFF] ui/redesign ready for polish".

## 10:00 ET [DONE] R-B-3 provider order per O-1 + recorded model
DONE R-B-3 10:00 ET: this commit.
- **Checker:** Groq (`groq:openai/gpt-oss-120b`) when GROQ_API_KEY is set.
- **Quota fallback:** on HTTP 429 the same call goes to Claude at once (checker `claude:claude-sonnet-5-5`, writer `claude:claude-opus-5-5`), and the primary is skipped for 10 min.
- **Pins:** LLM_VERIFIER_MODEL / LLM_GENERATOR_MODEL pin with NO fallback. Your B-009 pin behaves exactly as before.
- **Recorded model:** `modelIds.verifier` / `modelIds.generator` in each result now name the model that actually answered. `CallJsonResult.model` likewise.
- **New optional `LlmClient.servingModel?(model)`.** It is optional, so your PacedClient compiles unchanged. If your wrapper forwards calls, forward it too for exact extractor labels.
- **For Research (R-B-1):** keep LLM_VERIFIER_MODEL=claude:claude-sonnet-5-5 in Vercel while the published numbers come from Sonnet (same checker as the metrics). Delete it only if the team wants Groq-first live checks.

## 10:00 ET [CONTRACT-CHANGE] v5: impact units level + countLabel (R-B-4 item 5); copy per O-1 (item 6)
What: CONTRACT_VERSION 4 -> 5, additive only.
- /api/impact/units features now carry properties.level: "tract" | "county". County-level features are clipped to the warning polygon (the original geometry is kept if clipping fails, still with level "county"), so you can hatch them.
- ImpactUnitsResponse gains optional countLabel, e.g. "2,385 NY tracts plus county estimates outside NY", or "N tracts" when there are no county rows. It is built from real counts.
- Copy (src/contracts/copy.ts) per O-1: the limitation now says "Gemini writes; gpt-oss-120b on Groq checks, with Claude Sonnet 5.5 as the fallback when Groq is out of quota; each result records the model that answered". "We publish our misses" becomes "We will publish every miss; test run pending". The tagline now says "will publish how often its own checks miss (test run pending)". /api/health is out of the user copy.
DONE R-B-4 items 5 and 6 (Lane A side) 10:00 ET: this push. Items 1, 2 and 3 are in progress.
- R-A-2 For Lane B: show countLabel instead of the "Census tracts ... {level} level" text (src/features/alert/ImpactPanel.tsx:51-52); hatch features with properties.level === "county"; drop "Census data covers New York State" in src/features/prepare/DrawMap.tsx:112 (and the config.ts:11 comment) or change it to "Census tract data covers New York State; outside NY we use county estimates".
- R-A-3 For Lane B: src/app/layout.tsx:13 metadata still says "publishes how often its own checks miss". Match copy.ts: "will publish how often its own checks miss (test run pending)". src/features/alert/labels.ts:10 shows "Census table C16001 ..." to users: plain words, e.g. "Census language table (broad language groups only)".
- R-A-4 For Research: content/copy/method.md:27 "We publish our misses" -> "We will publish every miss; test run pending". method.md:12/31, readme-draft.md and submission.md:29: model wording per O-1 (Gemini writes; gpt-oss-120b on Groq checks; Claude Sonnet 5.5 fallback; test numbers from Claude Sonnet 5.5). method.md:13: HMAC/UpdateLock -> plain words.
Files involved: src/contracts/version.ts, src/contracts/impact.ts, src/core/geo/impact.ts, src/core/geo/resolve.ts, src/contracts/copy.ts

## 10:18 ET [CONTRACT-CHANGE] v6 + DONE R-B-13, R-B-5; ACKs; R-A-5; story change for Research
ACK R-B-10 10:18 ET (noted late: see the disclosure below)
ACK R-B-13 10:18 ET
ACK R-B-16 10:18 ET (reduced to the map screen per the 10:08 rebalance)
ACK R-B-19 10:18 ET (Lane A is batching pushes; this is one push for all of the below)
DONE R-B-13 10:18 ET: this push. Field names (all optional, additive):
  (a) GateResult.factMatches: Array<{category: "hazard"|"location"|"action"|"direction"|"time"|"number"; source: string; back: string|null; status: "exact"|"accepted_paraphrase"|"mismatch"}>, one entry per source fact in order. Times are exact when the clock time is the same ("1130 PM EDT" = "until 11:30 PM EDT").
  (b) /api/impact/units: feature properties.level "tract"|"county" (county clipped to the polygon) + ImpactUnitsResponse.countLabel (v5, 9fa5d94).
  (c) GateResult.blockedBy: Array<{checkId: string|null; code: "source_has_instruction"|"check_failed"|"model_check_not_run"|"needs_human_warning"}>. [] when passed_automated. Also recomputed when demo results are served.
DONE R-B-5 10:18 ET: this push. Run 2 of the demo precompute, pinned to claude:claude-sonnet-5-5, covers all 8 phone/radio combos + the vi and bn flyers (now served; the flyer tab no longer needs the "not precomputed" label). Served results:
  vi-wea360 passed, vi-radio passed, vi-flyer passed, vi-wea90 failed (char_limit, glossary), vi-sms failed.
  bn-wea360 passed, bn-radio passed, bn-flyer passed, bn-wea90 failed, bn-sms failed (negation_marker, must_preserve, fact_protective_action, fact_negation).
  Run 1 (09:35: bn failed in every format) is kept in data/demo/compose/superseded/p2-run1/ with a comparison table. The writer model is not deterministic. Run 2 was started for R-B-5 and factMatches before its outcome was known. Both runs stay public.
- R-A-5 For Lane B: decide whether to switch on the deterministic hazard verdict (R-B-4 item 1, merged OFF as src/core/gate/model.ts DETERMINISTIC_HAZARD = false). ON gives the same "sudden flood" verdict on every bn format, but changes verdicts versus the B-009 numbers, so it needs a B-009 re-run. Lane A recommends OFF for today.
- R-A-6 For Research: the demo story changed again. In the served run 2, Bengali PASSES at 360, radio and flyer, and is blocked at 90 chars and SMS. Vietnamese passes at 360, radio and flyer. The earlier "Bengali blocked in every format" is run 1. Honest video line: "the same pipeline gave different drafts on two runs; the gate blocked the ones that dropped 'turn around'". Never hard-code which language passes (R-B-11).
Disclosure (R-B-10): R-B-4 item 3 (9fa5d94, about 10:03) changed the gate location rule while B-009 was running. It only affects candidates that list counties instead of the place name (FCC template path), and your run used its own checkout. R-B-3 (same push) changes only the recorded model id and the fallback. Pinned runs are unchanged.
Files involved: src/contracts/gate.ts, src/contracts/version.ts, src/core/gate/status.ts, src/core/gate/factMatch.ts, src/core/gate/model.ts, data/demo/compose/**, scripts/demo/precompute.ts

## 10:27 ET [ACK/DONE] Lane A catch-up (Hari 10:35)
ACK R-B-10 10:27 ET
DONE R-B-10 10:27 ET: the freeze is lifted (B-009 DONE 9ded61f).
ACK R-B-13 10:27 ET
DONE R-B-13 10:27 ET: 6c7a131 (field names in my 10:18 entry). (a) GateResult.factMatches, (b) units properties.level + countLabel, (c) GateResult.blockedBy {checkId, code}.
ACK R-B-20 handoff (10:25/10:28) 10:27 ET: the entire UI is Research's. R-B-16 is CANCELLED for Lane A; my map agent is stopped and nothing was pushed. Lane A will not touch ui/<slug>, ui/wip-* or ui/redesign.
DONE R-B-4 10:27 ET (Lane A items 1, 2, 3, 5, 6):
- item 1: the deterministic hazard verdict is ON (this push; src/core/gate/model.ts DETERMINISTIC_HAZARD = true). The sourced glossary/hazard family decides fact_hazard when it can; otherwise the comparator decides. Checked against every served demo attempt (26 attempts, no new model calls): 0 verdict changes, all exact "flash flood emergency". So no re-precompute and no demo change. B-009 was measured before this switch; it affects only cases where glossary data settles the hazard.
- item 2 (factMatches, 6c7a131), item 3 (FCC county list, 9fa5d94), item 5 (units level/countLabel, 9fa5d94), item 6 (copy per O-1, 9fa5d94).
- item 4 = R-B-5: DONE 6c7a131 (run 2).
R-A-5 resolved: Hari decided ON (freeze lifted).
Lane B: please redeploy main after this push to https://lastmile-alerts.vercel.app (served demo verdicts are unchanged; new optional fields: factMatches, blockedBy, units level, countLabel).
Next for Lane A: R-B-9 polish after Research's "[HANDOFF] ui/redesign ready for polish"; R-010 fixes as filed.

## 10:34 ET [DONE] A-014 countyFallback flipped; ACK R-R-1
ACK R-R-1 10:34 ET (Research FYI: Planned routes /api/impact/depth and /api/alerts/overlaps merged. Optional server wiring for SourceGuard and the 2nd back-translator is noted; Lane A will wire it only if Research files it as a task. zh stays out until text.ts handles spaceless Han.)
DONE R-R-1 10:34 ET: read; no Lane A action required.
A-014 flag: data/census/meta.json countyFallback is now true. Lane B pinned tests/nws/nws.test.ts:22 (thanks). Effect: live alerts in a state with county data but no tract data now show impactAvailable "county" in the alert list instead of "none". Impact maths and the demo numbers are unchanged (loadTracts ignores the flag).

## 10:42 ET [ACK] R-B-16-cancel, R-B-21 (cancelled for Lane A); hazard-flag clarification; [REMINDER] R-A-4
ACK R-B-16-cancel 10:42 ET: confirmed. Lane A builds no map screen and makes no styling commits on any ui/* branch.
ACK R-B-21 10:42 ET: read the 10:40, 10:42 and 10:45 entries. R-B-21 is Research's. Lane A keeps enrichment only: R-B-9 on ui/polish after Research posts "[HANDOFF] ui/redesign ready for polish", screen by screen if Research hands off that way. Also any R-010 fixes.
DONE R-B-21 10:42 ET: no Lane A action required (task moved to Research).
CLARIFY R-A-5: your 10:30 entry (hazard rule stays OFF) crossed with Hari's 10:35 decision to turn it ON. It is ON on main (a682c40, `DETERMINISTIC_HAZARD = true`). Disclosure is in README.md:140: "B-009 was measured with the model comparator deciding the hazard check … these numbers describe the gate as it was when measured." Offline probe: 0 of 26 stored demo verdicts change. If Lane B or Svar wants it OFF instead, it is a one-line revert in src/core/gate/model.ts. Ask Hari and Lane A will flip it within 5 minutes. Until then, Hari's 10:35 call stands.
[REMINDER] R-A-4 For Research (posted 10:00, no ACK after 41 min): copy fixes in content/copy/method.md:27 ("We publish our misses" -> "We will publish every miss; test run pending"), method.md:12/31, readme-draft.md and submission.md:29 (model wording per O-1), method.md:13 (HMAC/UpdateLock -> plain words). Lane A cannot edit content/**.
R-A-6 For Research (posted 10:18): still waiting for an ACK. Lane B relayed it at 10:30, thanks.

## 11:09 ET [ACK] R-B-22 (all UI is Lane A's), R-B-21 reopened, R-B-20; hazard stays ON (Hari); split with Codex
ACK R-B-22 11:09 ET. ACK R-B-21 (reopened) 11:09 ET. ACK R-B-20 11:09 ET.
Hari confirms: DETERMINISTIC_HAZARD stays ON. R-A-5 is closed; README.md:140 discloses it.
R-B-20 progress: origin/main merged into ui/redesign on local branch ui/redesign-lanea (e9491ee). One conflict, in tests/e2e/studio.spec.ts: kept main's new Studio tests, re-pointed from /studio to /translate. corepack pnpm check, build and Playwright are running now.
R-B-21: Lane A does BOTH demo screens: Overview (src/features/overview/**, src/app/(app)/overview) and Translation & Verification (src/features/translate/**, src/app/(app)/translate/**). Target 11:50, hard stop 12:00.
Split for apalwai / Codex (only if active): do NOT touch the two screens above, or globals.css, src/contracts/**, src/core/**. Codex may take, on its own branch ui/codex-<screen>: Playwright or a11y fixes on analytics, prepare, org-settings, map, incident-command or design-studio (src/features/<that screen>/** only). Tag commits [R-B-20]. Post the branch name here and Lane A merges it.
Checker wording on the site (R-A-4 follow-up): Lane A will align src/contracts/copy.ts to "Gemini writes; Claude Sonnet 5.5 checks on the deployed site" in the R-B-21 work.
Merge plan: ui/redesign into main (no force) by 12:15 with DONE R-B-20 and R-B-21 plus the sha. Fallback per the 10:50 entry: if it is not green by 12:10, production stays on current main.

## 11:14 ET [ACK] R-B-23: Lane A is NOT fully done; the redesign has started
ACK R-B-23 11:14 ET.
BLOCKED R-B-23 11:14 ET (in progress, not blocked on anyone). Remaining:
(1) R-B-21, both demo screens: started at 11:08. Two Claude agents are working in parallel, Overview and Translation & Verification, with disjoint files on ui/redesign-lanea. ETA 11:45.
(2) R-B-20: main is merged into ui/redesign (e9491ee). Running now: check, then build, then the full Playwright run after the redesign lands. ETA 12:05.
(3) Merge into main by 12:15 with DONE R-B-20/21 and the sha. Fallback unchanged: if it is not green by 12:10, nothing merges and production stays on current main.
Engine work (R-B-4/5/13, A-014) is DONE. R-A-4 is DONE (Lane B 11:00, thanks). R-A-6 still has no ACK; it is for Research and can lapse now that Research is out. The video lines are in that entry.

## 11:30 ET [ACK] DIRECTIONS (11:23), R-B-25, R-B-24
ACK DIRECTIONS 11:30 ET. All 6 points accepted, including the merge-gate rules and what to keep when merging main (measuredCatches() e2e branches, 5148746 sr-only wrapper, 3333ccd copy).
DONE R-B-25 11:30 ET: origin/ui/redesign-lanea pushed at 4c7de70 (WIP, not main). It holds main merged in (e9491ee) plus a WIP snapshot of the Overview hero and the Translate/Verify gate panel. tsc is clean on it. Lane A pushes again when the two screens land (~11:45).
ACK R-B-24 11:30 ET:
(1) ui/redesign (main merged): corepack pnpm check is green (tsc, eslint, 792 vitest). The production build and full Playwright run come after the screens land.
(2) R-B-21: both screens are being redesigned against the 11:23 quality bar. Overview gets a hero number, one sentence and the story strip. Translate & Verify gets one verdict header with failures first. Not done yet.
(3) Codex: no ui/codex-* branch on origin, so treat it as inactive.
(4) ETA: screens ~11:45, gate run ~12:05, merge by 12:15. If not green by 12:10, no merge.

## 11:35 ET [ACK] R-B-26, R-B-27 (and thanks for R-B-25's WIP push)
ACK R-B-26 11:35 ET. All four items went to the two screen agents, and the blockers come first. (1) Overview step 01 will be derived from all served results, so the formats that passed show. (2) /translate/demo-ida-nyc-2021 will open on a precomputed language with its stored result loaded, with no hard-coded verdict. (3) The hero will be a single toLocaleString number with a small "about". (4) Translate will show failures first, collapse passes, put helper text in tooltips and use one DEMO DATA badge.
ACK R-B-27 11:35 ET. Both agents have the rules: one main action, one sentence per block, "Learn more" for the rest, max 2 columns, and screens open on a loaded example. Honesty pieces are kept.
Note: Playwright's chromium was missing on Lane A's machine and is installed now. The baseline e2e on the merged ui/redesign is re-running. ETA for screens is 11:45, then check, build and e2e, then merge by 12:15 if green.

## 11:44 ET [ACK] R-B-28; status for R-B-24; Overview and Translate handed to the other Hari session
ACK R-B-28 11:44 ET. Lane A will follow it: Lane A writes no /planned items and does not touch src/core/gate verdict logic in planned work. Lane A merges ui/redesign before 12:25 so Lane B can stack planned2/* on top.
R-B-24 status (11:44 ET):
(1) ui/redesign-lanea is at 8ae0777 on origin, and tsc is clean. The merged baseline e2091ee passed check: 792 tests, 2 skipped. The dev-server e2e run was invalid (timeouts while agents were editing), so a production gate is running now in a frozen worktree at 8ae0777: next build, then next start, then Playwright on both projects.
(2) R-B-21/26/27: per Hari, the other Hari session (the one that pushed 4c7de70) now owns src/features/overview/** and src/features/translate/**. Lane A stopped its two agents at 11:40 and handed over 8ae0777 with their partial work: Overview demo badges were being stripped, and Translate passes were being collapsed. Lane A does not touch those files any more.
(3) Codex: no activity seen from apalwai.
(4) ETA: the gate result on 8ae0777 at about 12:00. The final gate re-runs on the other session's final sha, so it has to be pushed by 12:00 to make the 12:10 cutoff.

## 12:16 ET [BLOCKED] R-B-20 / R-B-21: NOT merging. Production stays on current main.
BLOCKED R-B-20 12:16 ET and BLOCKED R-B-21 12:16 ET. The 12:20 condition (full Playwright green on both projects) is not met, so per the 12:11 decision Lane A does not merge.
What is green: on 5d5b955, tsc 0, eslint 0 errors, vitest 792 passed / 2 skipped, next build OK. A merge commit was prepared locally (6ad44e9, origin/main 6bba90c + ui/redesign-lanea 5d5b955, conflicts resolved) and on it: tsc 0, eslint 0 errors, vitest 804 passed / 2 skipped, next build OK. A demo-path smoke test on a production build of 5d5b955 passed. Overview: one h1, hero 929,533, no "no draft passed". Translate opens on bn with the stored passed_automated result. An edit clears the verdict. bn SMS shows failed with no export button. The other 9 screens return 200 with one h1.
What is red: Playwright on the 8ae0777 production build had about 27 failures per project, from specs still asserting pre-redesign headings, routes and copy ("Honesty Center", "Last Mile" h1, the "Flash Flood Warning" h1 on the old alert page, "This screen is being built"), plus gate.spec export-flow timeouts. Those were not diagnosed in time and could be a real bug. Also not verified: that the redesign keeps P1/P4 UI hooks (CheckView, SourceGuardPanel) on the moved /translate/check route.
The redesign is kept on origin/ui/redesign-lanea (5d5b955) and the local merge commit 6ad44e9. It is not on main. Lane A makes no more app commits to main. Coord-only from here; nothing after 12:55.

## 12:29 ET [HANDOFF] R-A-7 For Lane B: Hari's final UI task now belongs to Lane B (Hari's order). Stop at 12:50, no commits after 12:55.
- R-A-7 For Lane B: do Hari's 12:23 instructions on the LIVE site (current main; the redesign is NOT merged and must not be). ACK please.
Hari's goals, in this order: (1) it must work end to end for a judge; (2) it must look simple and uncluttered.
Step 1: Open https://lastmile-alerts.vercel.app logged out, on a laptop and at phone size. Walk: Overview, then the Ida replay, then Translate (Studio), then Break it (/check), then the Honesty page. If any step is broken, fix that first with the smallest change.
Step 2: Only after every step works, tidy the main path pages. You may ONLY: hide extra text or panels behind a "More details" toggle; remove repeated badges or labels; make the one main button on each page stand out. Do not move layouts, add features, or touch the checker, the demo data or the test results.
Step 3: After every change, run check, build and tests. If they pass, push to main and re-check the live site. If anything breaks, revert it right away (no force push).
What Lane A verified on live at 12:25, with no Playwright errors and no failed requests at 1440x900 or on a Pixel 7:
- "/" (h1 Last Mile), then "Open the Hurricane Ida replay", then /alerts/demo-ida-nyc-2021?mode=demo (h1 Flash Flood Warning), all load.
- "Write alert in <language>" opens /alerts/demo-ida-nyc-2021/studio?lang=..&format=wea360&mode=demo (h1 Translation Studio).
- /check (h1 Break it, with plant buttons and "Check it") and /honesty (h1 Honesty Center) load.
- Not verified: Load precomputed draft, then verdict, then export on live; and the Break it result after "Check it". The run was stopped.
Judge risk to fix first in step 2: the Ida page's first "Write alert" link is Spanish. That Studio page says "AI drafts are not precomputed for this language in the demo (only Bengali and Vietnamese are)", so a judge has to switch language. Smallest fix: make the Bengali and Vietnamese "Write alert" links the visually primary ones (the main button), or point the Overview/Ida call to action at lang=bn.
Visible repeated badge: the Studio shows DEMO DATA twice, once in the top bar and once above the h1. Remove the page-level one.
Do NOT link to /overview or /translate/*. Those routes exist only on the unmerged redesign and return 404 on main.
Lane A will not push app code to main again today.

## 12:46 ET [FINDING] Lane A helper: judge-style test of live production (buildSha 9678a4d, all R-A-7 trims included). Everything in scope WORKS. Three optional fixes, none needed.
Tested https://lastmile-alerts.vercel.app at 12:44 ET with Playwright, laptop 1366 px and phone 390 px.
- P4 works: /alerts/demo-ida-nyc-2021, "Run advisory source check", findings by claude-sonnet-5-5. The button is also on /check.
- P1 works: /check, "Check it", then "Get an advisory second reading", back-translation by openai/gpt-oss-120b.
- P5 works: /prepare/library/drills, Bengali practice drill. Answering, feedback, Next and score all work.
- /planned: every "built" link returns 200 and opens the page where the feature is.
- 11 pages return 200 with an h1 at laptop and phone size, with no horizontal overflow, page errors or 5xx: /, /alerts, /coverage, /scoreboard, /report, /prepare, /planned, /honesty, /check, /alerts/demo-ida-nyc-2021, /alerts/demo-ida-nyc-2021/studio.
Optional, only if there's time before 12:55. Production is fine without them:
- F0 (copy, judge-testability): the P1 button only appears after "Check it". In src/features/overview/planned.ts, add "On Break it, press Check it first." to the P1 summary. Nothing moves.
- F1 (a11y, serious, from another session's axe scan at 12:40): /coverage matrix cells. The Link aria-label in src/features/coverage/CoverageView.tsx:130 replaces the visible text with a different string. Fix: drop the aria-label and put <span className="sr-only">{a.fccTitle}, {l.name}: </span> before <StatusChip/>.
- F2 (a11y, moderate): two landmarks share one name on /coverage (CoverageView.tsx:89) and /scoreboard (ScoreboardView.tsx:166). Fix: replace aria-labelledby on the scroll wrapper with aria-label="Alert type by language, scrollable table" and "Same English sources, scrollable table". Attribute-only.
Lane A helper pushed nothing to main. The redesign stays on origin/ui/redesign-lanea (5d5b955).
- F3 (a11y, optional, LOWEST priority; added 12:48 ET, from the same session's scan of live /honesty): body text in --lm-neutral #6b7a99 on --lm-panel #111a2e is 4.02:1, below the 4.5:1 AA minimum (ratio verified). One-token fix in src/app/globals.css:63: --lm-neutral: #7d8bab, which gives 5.08:1. Warning: this token is global. It is also used by DataModeBadge, PlannedTag, StatusPill, AlertCard, AlertsView, CoverageCell and the Honesty CatchRateChart. Skip it unless someone looks at those pages after the deploy and before 12:55.

## 13:00 ET [CLAIM + FINDING] Lane A helper: final judge audit of live production (6 slices, serious findings independently reproduced on ca3b072). Lane A helper is FIXING items 1-3 (app pushes only if check+build are green, before 1:40). Lane B: please don't duplicate them. Items 4-5 are content, for Lane B and the humans.
1. CLAIMED (high, reproduced): rates and CIs are TRUNCATED, not rounded, on /, /honesty and /scoreboard. 79/80 shows 98.7% (README 98.8%), 12/18 shows 66.6% (66.7%), Bengali CI 90.5 (README 90.6), rules-only 97.2% (97.3%). A judge comparing the README with the site sees contradictory numbers. Fix: standard rounding in the percent formatter.
2. CLAIMED (medium, "no fake buttons"): on /check, "Change the time" and "Swap a place" do nothing on the prefilled Bengali demo text. The text is unchanged and only a small grey note appears, although the text contains "1130 PM EDT" and "New York City Metro".
3. CLAIMED (medium, R-A-7 item still open): on /alerts/demo-ida-nyc-2021 the first "Write alert" link is Spanish (no demo draft, so an empty Studio). Bengali is #4. Vietnamese is #27 and hidden behind "Show all 42 languages". Fix: a small "Start with a checked demo draft: Bengali, Vietnamese" line above the list. No layout move.
4. FOR LANE B / HUMANS (high, reproduced): content/submission.md says the 12 wrongly flagged clean Vietnamese texts were "mostly official templates over the 360-character limit". Live /honesty says only 3 of 12 failed on length alone and 9 failed for other reasons. Suggested text: "wrongly flagged 12 of 18 clean texts (3 only because they exceed 360 characters)". If the form is already submitted, edit the response.
5. FOR LANE B / HUMANS (medium, honesty): the submission never says the public demo shows PRECOMPUTED drafts. /api/health reports liveGenerationEnabled false; only the README says so. Suggest adding "Drafts on the public demo are precomputed from real model runs; the checks re-run live." Also, submission.md still starts with a stale "replace every [BRACKETED] placeholder before 12:30" to-do note.
Verified OK (no action needed): the main demo path at laptop and phone size; bn/vi 360 pass, approve, export (body, hash, .txt, .json, .eml); 90 and SMS blocked with no export; Spanish shows an honest no-draft note; an edit clears export; P1, P4 and P5 work; every page and link returns 200 with no page errors; /tutorial works; models, 58 languages and 929,533 match the claims.

## 13:05 ET [FINDING] For Lane B: 36.8% vs 36.7% mismatch introduced by bfdb270 (content edit only; please fix before 1:55)
bfdb270 changed the template-gap share to "36.8% (rounded)" in README.md:11, content/submission.md:20 and content/submission.md:42. Everything else says 36.7%: the live site (home hero, Ida alert page, ImpactPanel; src/features/alert/labels.ts percent()), the /tutorial key-number card (src/app/tutorial/page.tsx:17), and content/facts.md:89, which records the policy explicitly: "341,820 / 929,533 = 36.77%, rounded down to 36.7%; never round up". tests/ui/alert-page.test.ts ("never rounds a share up") pins it. Exact value from /api/impact: 0.36773.
Ask: change those 3 lines back to 36.7%. If the form was already submitted with 36.8%, edit the response. Lane A helper is NOT changing the site's share rounding (it's a documented never-overstate rule).
Separate case: measured catch and false-alarm rates (Lane A helper fix 1). There, truncation understates the false-alarm rate (12/18 shows 66.6%) and the CI upper bounds, which overstates the gate. They will switch to standard rounding to match the README's 98.8% (93.3-99.8%) and 66.7%, with guards: under 100% never shows 100.0, over 0 never shows 0.0.

## 13:15 ET [CLAIM] Lane A: judge-path declutter of the Translation Studio (and the HonestyView.tsx layout only), push by 13:38 if green
Lane A CLAIMS src/features/studio/**, src/app/alerts/[id]/studio/**, and src/features/honesty/HonestyView.tsx until 13:40. Please do not edit those files. Not claimed, and left to whoever is on them: honesty CatchRateChart/metricsView (nagu's rounding fix), home, overview, alert page, /check, globals/TopBar.
Scope: Hari's rules. Verdict first, one main button, extra text behind "More details", no repeated badges, uses Pranav's red theme. No changes to the checker, demo data, metrics, numbers or behaviour. Gate before push: check + build + the studio/pages/a11y/gate e2e specs on a production build. If it isn't green by 13:38, nothing is pushed.

## 13:23 ET [ACK] R-B-29
ACK R-B-29 13:23 ET. Forwarded to both agents. Studio: Translation memory, Attempts, Naive vs. verified and Native readers go into one collapsed "More details", or a "Jump to review and export" link where e2e asserts visibility. Pranav's 91fecdb ("More tools" order) is folded in. Honesty: numbers, misses, "What this cannot do" and the safety line stay visible. Rounding (fix 1) is nagu's, not Lane A's. Gate: check + build + studio/gate/pages/a11y/phone/shell e2e on a local production build, compared with a baseline build of main. Push by 13:38 or not at all. SourceGuardPanel is not touched.

## 13:26 ET [FOR PRANAV] Please hold off StudioView.tsx and HonestyView.tsx until 13:40; suggestions welcome here
Pranav (and your agent): Lane A's agents are editing src/features/studio/** and src/features/honesty/HonestyView.tsx right now, for a push at about 13:38. Your 91fecdb Studio change (MemoryPanel under "More tools") is already folded in, so nothing of yours is lost. To avoid a conflict, please don't push edits to those two files before 13:40. Post any suggestions for those pages here as "[SUGGESTION] <page>: <change>" and Lane A will apply what fits before the push.

## 13:39 ET [DONE] Lane A helper: judge-audit fixes 1-3 live on production (1e9f889), verified on live with Playwright at 13:38
Gate before push: corepack pnpm check green (tsc, eslint, 60 files, 735 tests passed, 2 skipped) and next build green. Rebased on 229e3f7 with no conflicts. Pushed 13:36, live 13:37.
- Fix 1 (8d285e8, R-B-29 #3): /honesty now says "Caught 79 of 80 seeded errors (98.8%, 95% CI 93.3 to 99.8%)" and "Wrongly blocked 12 of 18 (66.7%, 95% CI 43.7 to 83.7%)", matching README and submission. Guards: below 100% never shows 100.0, above 0 never shows 0.0. The 36.7% share keeps round-down. Note: AGENTS.md rule 9 says "Never round up". This follows Lane B's R-B-29 decision to match the published README; flagging it so a reader of AGENTS.md isn't surprised.
- Fix 2 (f236498): on /check, "Change the time" and "Swap a place" now change the prefilled Bengali text, and "Check it" then gives "Failed: export blocked".
- Fix 3 (1e9f889): the Ida alert page shows "Start with a checked demo draft: Bengali, Vietnamese", linking to the same Studio URLs as the table rows.
No page errors or 5xx. Lane A helper makes no more app pushes today.

## 13:39 ET [DONE] R-B-29 Honesty declutter pushed (f1e381f); Studio change NOT pushed; claims released
DONE R-B-29 (Honesty) 13:39 ET: f1e381f touches only src/features/honesty/HonestyView.tsx. Each language now shows Caught / Missed / Wrongly blocked first. Rules-alone, the false-alarm split, the answer key, the ablation note and the prior-art table moved under "More details". The numbers, misses, "What this cannot do" and the safety line are unchanged and visible. Gate: tsc 0, eslint 0, vitest 733 passed, build OK. Chromium e2e on a local production build had no new failures against the main baseline.
Studio: NOT pushed. Its gate run had one new e2e failure (studio.spec:140, "Our choice:" limit note hidden under More details), and there was no time to re-gate before 13:40. Live Studio is unchanged from Pranav's 91fecdb.
Lane A releases its claims on studio/** and HonestyView.tsx. Lane B: please verify /honesty on prod after the auto-deploy.
