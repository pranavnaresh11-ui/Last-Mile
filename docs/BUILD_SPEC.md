# Last Mile: Build Spec v3 (final)

> **Status**: Final build spec for the Blind Spot Hackathon. Where anything conflicts, this file and `AGENTS.md` win.
> **Deadline**: Submission closes **Sunday Dec 13, 2026, 1:00 PM ET** (no extensions). Internal feature freeze: **10:00 AM ET**. Target submit time: **12:30 PM ET**.
> **Who builds**: Lane A (Engine), Lane B (Product & Evaluation), Research teammates (R, `content/**` only). Read `AGENTS.md` first.

---

## 1. Status Labels

- **NOW**: core. Must work and be deployed by checkpoint C4 (7:30 AM ET).
- **NEXT**: build after C4 and before 10:00 AM freeze, in listed order.
- **PLANNED**: shown on `/planned` with `PlannedTag`. Not built. No buttons.
- **CUT**: not built, not shown.

## 2. The Product in One Page

- **Name**: Last Mile
- **One sentence**: Last Mile checks that the life-saving instruction, including every "do not," survives translation into the languages people in a warning area actually read, inside phone-alert character limits, and it publishes how often its own checks miss.
- **End-to-end flow**:
  1. Loads an NWS alert (live from `api.weather.gov` or labeled `DEMO DATA` snapshot: Sept 1, 2021 NYC Flash Flood Emergency during Hurricane Ida).
  2. Estimates people inside the warning polygon with potential language-access needs (speak English less than "very well", ACS Census), ranked by language, showing Spanish ("currently carried by phone alerts"), non-Spanish gap, and no-FCC-template gap (even after June 12, 2028).
  3. Composes the alert inside phone-alert limits (**360 characters** standard; **90 characters** legacy stress test), preserving priority order: `protective action > hazard > location > direction > negation > timing > context` (exception: never drop a negation while keeping its action).
  4. Runs a **verification gate**: deterministic rule checks first (no AI), then independent model checks by a separate verifier with no access to the source. Blocks lost/changed hazard, action, "do not", direction, place, time, or number.
  5. Human reviews and exports a **relay and review pack** (`UNOFFICIAL DRAFT` header, checked text, English back-translation, reviewer checklist, verification hash). Server re-checks on export and blocks if updated, cancelled, or expired (**UpdateLock**).
  6. **Test lab** measures the gate on seeded errors (using FCC official human Vietnamese translations as answer key where they exist) and publishes catches, misses, false alarms with 95% Wilson CIs, and a rules-only ablation baseline.
- **Operational split**: fast-onset alerts (tornado) are prepared before the event in Preparedness Mode; longer-fuse alerts (flash flood, hurricane, storm surge) use the live compose-and-check flow.
- **Demo languages**: Main = **Bengali (`bn`)** (no FCC template, confirm from A-006 Census top-10); Second = **Vietnamese (`vi`)** (official FCC human answer key for the test lab).

## 3. Verified Facts (Section 3.1) & Unverified Claims (Section 3.2)

### Verified (use exact wording)
- **Ida deaths, NY State** (NY AG March 2022): "The storm caused 18 deaths in New York, and the majority of those individuals were of Asian descent and did not speak or had limited proficiency in English or Spanish."
- **Ida alerts language** (NY AG 2022): "NWS alerts were sent out to New Yorkers in only English and Spanish."
- **Ida deaths, NYC** (NY AG 2025): "13 lives in New York City" (never merge with state's 18).
- **Phone alerts today** (GAO-26-107680): NWS provides cell phone alerts in English and Spanish; TV and radio alerts are usually English only.
- **Character limits** (47 CFR 10.430): Carriers must support up to **360 characters**; 90-character limit applies only to network elements that cannot carry 360. In June 2026 FCC proposed retiring 90-char WEA (FCC 26-38; DA 26-812; comments closed Sept 29, 2026; no final rule found).
- **FCC templates** (FCC DA 25-1078): 18 alert types; 13 languages (Arabic, Chinese Simplified/Traditional, French, German, Haitian Creole, Hindi, Italian, Korean, Portuguese, Russian, Spanish, Tagalog, Vietnamese) plus English & ASL; optional for alerting authorities; carriers must support by **June 12, 2028**; slots `[SENDING AGENCY]`, `[LOCATION]`, `[TIME]`, `[URL]`.
- **2022 WEA counts** (Federal Register 2024-07401): Of 8,316 WEA messages in 2022: 2,325 Tornado Warnings, 2,184 Flash Flood Warnings.
- **NWS AI translation**: NWS uses LILT AI translation for some products (30+ offices; websites and weather radio); paused April 2025 when contract lapsed, resumed after renewal.
- **Quality unknown** (ACL 2026 LT4CPR): 2026 survey of US emergency managers found they often lack insight into automated translation quality.

### Unverified — DO NOT USE until R-001 confirms in `content/facts.md`
- "27.4 million Americans..." and per-language percentages (Vietnamese 55.6%, Khmer 50.6%, etc.).
- 1987 Saragosa, TX / 2013 Oklahoma deaths claims.
- Claiming GAO says NWS skips AI translation for phone alerts "because of character limits."
- Claiming specific languages Ida victims spoke beyond NY AG wording.

## 4. Architecture, Contracts & Cross-Lane Signatures

- **Canonical contracts**: `src/contracts/**` (frozen at C1 `c1-stubs`; additive-only thereafter).
- **Canonical copy**: `src/contracts/copy.ts` (`COPY`). Always import; never retype.
- **Cross-lane functions** (fixed signatures — do not change without `CONTRACT-CHANGE`):
  - `src/core/limits` (A-002, isomorphic): `countText`, `getFormatLimit`, `truncateToLimit`, `detectEncoding`, `smsSegments`, `graphemes`
  - `src/core/gate` (A-008/A-010): `runGate`, `runRuleChecks`, `runSourceChecks`, `runModelChecks`, `decideStatus`, `extractSourceFacts`, `hashText`
  - `src/core/llm` (A-009, server-only): `createLlmClientFromEnv`
  - `src/core/languages` (A-007): `getLanguageConfig`, `getGlossary`, `getMustPreserve`, `listLanguageInfos`
  - `src/core/fcc` (B-004): `loadFccTemplates`, `findTemplate`, `fillTemplate`, `FCC_LANGUAGE_TO_CODE`
  - `src/core/harness` (B-007, isomorphic): `applyCorruption`
  - `src/core/nws` (B-003): `getAlerts(mode)`, `getAlertDetail(id, mode)`

## 5. API Routes

All routes export `runtime = "nodejs"` and `dynamic = "force-dynamic"`; heavy/model routes also export `maxDuration = 60`. All responses are validated with their Zod schema before returning.

| Route | Method | Request | Response | Owner (Real Task) |
| --- | --- | --- | --- | --- |
| `/api/alerts?mode=live\|demo` | GET | query | `AlertsResponse` | Lane B (B-003) |
| `/api/alerts/[id]?mode=` | GET | path/query | `AlertDetailResponse` | Lane B (B-003) |
| `/api/alert-status/[id]?simulate=` | GET | path/query | `AlertCurrency` | Lane A (A-011) |
| `/api/impact` | POST | `ImpactRequest` | `ImpactResult` | Lane A (A-006) |
| `/api/impact/units` | POST | `ImpactRequest` | `ImpactUnitsResponse` | Lane A (A-006) |
| `/api/gap-summary` | GET | none | `GapSummary` | Lane A (A-014 NEXT) |
| `/api/languages` | GET | none | `LanguagesResponse` | Lane A (A-007) |
| `/api/compose` | POST | `ComposeRequest` | `ComposeResult` | Lane A (A-010) |
| `/api/verify` | POST | `VerifyRequest` | `GateResult` | Lane A (A-010) |
| `/api/export` | POST | `ExportRequest` | `ExportResult` | Lane A (A-011) |
| `/api/health` | GET | none | `HealthResponse` | Lane A (A-001, A-013) |

## 6. Model Layer Prompts (Section 12)

- Models: `ANTHROPIC_MODEL` (default `claude-sonnet-5-5`), `ANTHROPIC_VERIFIER_MODEL` (default `claude-opus-5-5`).
- Temperatures: extraction `0`, back-translation `0`, comparator `0`, composer `0.2`.
- Forced tool calls via Anthropic SDK `messages.create` with `tool_choice: { type: "tool", name }`, timeout `25s`, 1 retry on network error or invalid JSON.
- Compose loop: max 3 attempts; stops early on `passed_automated`, `cannot_fit`, or `model checks unavailable`.
- Security & Cost control:
  - Signed token (`src/core/security/token.ts`): `base64url(payload) + "." + base64url(HMAC-SHA256(payload, VERIFY_SIGNING_SECRET))`, max 6 hours age, constant-time compare, `h === hashText(candidateText)`. Issued only when `passed_automated`.
  - `LIVE_GENERATION` (`on`/`off`), `MODEL_CHECKS` (`on`/`off`), `DAILY_MODEL_CALL_CAP` (default 300), per-IP cap (20 model calls / 10 min -> 429 `rate_limited`).

## 7. Task Summary & Checkpoints

- **C0 (`c0-scaffold`)**: A-000 done -> unblocks B-001.
- **C1 (`c1-stubs`)**: A-001 done -> contracts frozen; ownership of `src/core/nws/**` & `src/app/api/alerts/**` transfers to Lane B.
- **C2 (`c2-data`)**: A-004, A-005, A-006, B-003 done -> real demo alert + Census impact + live NWS feed.
- **C3 (`c3-gate`)**: A-007, A-008, A-009, A-010 done -> full verification gate + compose/verify live.
- **C4 (`c4-core`)**: A-011, A-012, A-013, B-005..B-010 done -> full demo flow deployed on Vercel + first harness run.
- **C5**: R-010 judge test (8:15 AM ET).
- **C6 (`c6-freeze`)**: 10:00 AM ET feature freeze (bug fixes & README only after freeze).

### Cut Order (Section 21.2 — cut from top first)
1. B-018 read-aloud, B-017 template concordance
2. B-015 Preparedness Mode
3. A-015 households (B16002)
4. A-014 county fallback and gap summary
5. A-016 SMS, radio, flyer formats (keep 360 & 90)
6. B-012 Break-it page
7. A-017 FCC template translator

**Never cut**: demo alert, impact panel, Studio with budget & phone preview, rule checks, model checks, naive vs. verified, export with UpdateLock, harness numbers with misses & intervals, Honesty Center, limitations, video.

> Refer to the full Build Spec v3 PDF for exact prompt templates (Section 12.2–12.5), gate check tables (Section 11), corruption rules (Section 15.2), UI specifications (Section 16), copy drafts (Section 20), and source URLs (Section 22).
