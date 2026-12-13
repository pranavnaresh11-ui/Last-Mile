# Last Mile

> **Last Mile checks that the life-saving instruction — including every "do not" — survives translation into the languages people in a warning area actually speak, inside phone-alert character limits, and publishes how often its own checks miss.**

*Built during the [Blind Spot Hackathon](https://blindspothack.io) (Dec 12–13, 2026) — theme: **"After the headlines."***

> **Important safety boundary:** Last Mile **never sends, issues, or transmits alerts.** It prepares checked drafts for a human alert originator. Every exported text block begins with:
> `UNOFFICIAL DRAFT, prepared with Last Mile. Not an official alert. Verify against the National Weather Service before sharing.`

---

## Live Demo

- **Production URL:** https://lastmile-alerts.vercel.app
- **Backup URL:** https://last-mile-git-main-pranavnaresh11-uis-projects.vercel.app (may lag behind main)
- **Demo Mode (no login, no API key required):** Opens directly to a real, labeled **DEMO DATA** historical replay of the **September 1, 2021 Hurricane Ida New York City Flash Flood Emergency** (`demo-ida-nyc-2021`), with real National Weather Service warning polygon, Census ACS 2020–2024 tract impact estimates, and verification checks.

---

## The Problem ("After the headlines")

- **Hurricane Ida (Sept 2021):** National Weather Service (NWS) alerts in New York went out only in English and Spanish. The New York Attorney General reported in March 2022 that *"the storm caused 18 deaths in New York, and the majority of those individuals were of Asian descent and did not speak or had limited proficiency in English or Spanish."* (A 2025 NY AG release separately cites *13 lives in New York City*; state and city counts are never merged.)
- **The headline faded; the gap did not:** Phone alerts (Wireless Emergency Alerts, WEA) are still currently issued in English and Spanish, while TV and radio alerts are usually English-only (GAO-26-107680, Jan 2026). In January 2025, the FCC adopted pre-translated WEA templates for **18 alert types** in **13 written languages** plus English and ASL video, then went nearly ten months without publishing the rule; carriers have until **June 12, 2028** to support them (FCC DA 25-1078), alerting authorities are not required to use them, templates only display in the phone's default language, and major languages such as **Bengali** have no FCC template at all.
- **Scale of language-access needs:** Per primary U.S. Census Bureau ACS 2020–2024 5-year Detailed Table `B16001`, **27,139,643** U.S. residents age 5+ (**8.58%**) speak English less than "very well" (including 57.7% of Vietnamese speakers, 53.4% of Khmer speakers, 51.2% of Chinese speakers, 50.5% of Korean speakers, and 41.5% of Bengali speakers).
- **The verification blind spot:** Translators already exist (NWS uses LILT AI translation for web/radio products across 30+ offices — which paused in April 2025 when the contract lapsed; commercial notification platforms embed machine translation). A 2026 ACL workshop survey found U.S. emergency managers often lack insight into automated translation quality. **We found no free tool** that estimates who inside an active warning polygon has potential language-access needs, composes drafts inside phone-alert character limits, checks deterministically and independently that the life-saving instruction survived, and publishes its own miss rate.

---

## Key Capabilities & Operational Split

- **Fast-onset alerts (Tornado, Extreme Wind, Earthquake, Snow Squall):** Prepared *before* an event inside **Preparedness Mode** (`/prepare`), always labeled `SIMULATION` and never exportable as live alerts.
- **Longer-fuse alerts (Flash Flood, Hurricane, Storm Surge, Wildfire, Boil Water):** Handled through the live alert → impact map → Translation Studio → Verification Center → human review → Relay & Review Pack export workflow.
- **Character limits & formats:** Phone alerts allow up to **360 characters** (47 CFR § 10.430); some older network parts only carry **90 characters** (which the FCC proposed retiring in June 2026, FCC 26-38). Last Mile tests both — plus **SMS** (2-segment budget, 160 GSM-7 / 70 UCS-2), **30-second radio scripts**, and **600-character printable flyers** — with a live phone cutoff preview showing the exact words a legacy handset would truncate.
- **Honesty Center (`/honesty`) & Break-It Lab (`/check`):** Publishes full test-lab results (including every missed corruption), rules-only ablation, per-language support badges (`tested` / `partly_tested` / `untested`), prior art comparison, limitations, primary sources, and a live sandbox where judges can plant errors and watch the gate catch or miss them.
- **Planned features (`/planned`):** Explicitly labeled **Planned** with no dead buttons (SourceGuard, second-vendor back-translator, translation memory, multi-agency roles/approvals, delivery tracking, after-action reports, overlapping-alert comparison, age/disability metrics, tract uncertainty heatmap, coverage matrix, HumanReadback at scale, flyer Design Studio, email/social exports).

---

## Tech Stack

- **Framework:** Next.js `16.5.1` (App Router, `src/` layout, TypeScript strict), React `19.3.1`, pnpm `12.29.0`
- **UI & Visualization:** Tailwind CSS `4.3.3`, shadcn/ui, MapLibre GL JS (OpenFreeMap / OpenStreetMap fallback), Recharts
- **Geospatial & Validation:** `@turf/turf`, `zod` `4.6.7`, `@noble/hashes`, `Intl.Segmenter`
- **Model Layer (`TEAM.md` O-1):** server-only, two model families. Google **Gemini API** writes (`gemini-3.5-flash-lite`). The checker (extractor, back-translation, comparator) is OpenAI's open-weight `gpt-oss-120b` on **Groq** (`groq:openai/gpt-oss-120b`). When a primary model is out of quota, that call falls back to Anthropic's **Claude**: Sonnet 5.5 for the checker, Opus 5.5 for the writer. Each result records the model that actually answered. `LLM_VERIFIER_MODEL` pins one checker with no fallback; the test-lab run pins `claude:claude-sonnet-5-5`.
- **State & Testing:** TanStack Query, Zustand, Vitest, Playwright
- **Deployment:** Vercel (serverless Node runtime; no database, no auth, no Redis — verification state travels in server-signed HMAC tokens)

---

## Quickstart (Local Development)

### Prerequisites
- Node.js 20+ (LTS) and `pnpm` (`corepack enable`)

### Install & Run
```bash
git clone https://github.com/pranavnaresh11-ui/Last-Mile.git
cd Last-Mile
pnpm install
cp .env.example .env.local
```

Generate a 32-byte signing secret for `VERIFY_SIGNING_SECRET`:
```bash
openssl rand -base64 32
```

Start the dev server:
```bash
pnpm dev              # default port 3000 (Lane B)
pnpm dev -p 3001      # alternate port (Lane A)
```

> **No API key? No problem.** Without `GEMINI_API_KEY`, the app still runs cleanly: Demo Mode uses precomputed results and deterministic rule checks, and model checks show `skip` (`"model check unavailable (no API key)"`) with status `needs_human` (never `passed_automated`).

### Environment Variables (`.env.example`)

| Variable | Required | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | For live compose & model checks | Google AI Studio API key (server-only; never exposed to client) |
| `GEMINI_MODEL` | For live compose | Generator (composer) Gemini model ID |
| `GEMINI_VERIFIER_MODEL` | No | Gemini verifier model ID, used only when no Claude or Groq key is set |
| `ANTHROPIC_API_KEY` | For the Claude fallback | Anthropic API key (server-only). Quota fallback: checker `claude:claude-sonnet-5-5`, writer `claude:claude-opus-5-5`; checker when no Groq key is set |
| `GROQ_API_KEY` | For the primary checker | Groq API key (server-only). Checker `groq:openai/gpt-oss-120b` |
| `LLM_GENERATOR_MODEL` / `LLM_VERIFIER_MODEL` | No | Provider-neutral model ids: `claude:<id>`, `groq:<id>`, or a bare Gemini id |
| `LLM_GENERATOR_THINKING` / `LLM_VERIFIER_THINKING` | No | Reasoning level per role (`low`/`medium`/`high`) |
| `LLM_MIN_INTERVAL_MS` | No | Minimum gap between real model calls for offline batches (default `0`) |
| `LLM_TIMEOUT_MS` | No | Per model call timeout in ms (default `40000`) |
| `VERIFY_SIGNING_SECRET` | Yes | 32+ random bytes (base64) for HMAC-SHA256 verification tokens |
| `NWS_USER_AGENT` | Yes | Required `User-Agent` header sent to `api.weather.gov` |
| `CENSUS_API_KEY` | No | Optional; raises Census API rate limits for `pnpm data:census` |
| `LIVE_GENERATION` | No | `on` or `off` (default `off` in production; serves precomputed demo drafts) |
| `MODEL_CHECKS` | No | `on` or `off` (default `on`) |
| `DAILY_MODEL_CALL_CAP` | No | Best-effort per-instance daily model call cap (default `300`) |
| `NEXT_PUBLIC_DEFAULT_MODE` | No | `demo` or `live` (default `demo`) |
| `E2E_BASE_URL` | No | Target URL for Playwright end-to-end tests |

### Scripts (`package.json`)

| Command | Description |
| --- | --- |
| `pnpm check` | Run TypeScript typecheck + ESLint + Vitest unit tests |
| `pnpm build` | Production Next.js build |
| `pnpm test` / `pnpm test:e2e` | Run Vitest unit suite / Playwright E2E suite |
| `pnpm data:demo` | Capture Hurricane Ida NYC replay from Iowa Environmental Mesonet |
| `pnpm data:census` | Build simplified NY tract GeoJSON + ACS 2020–2024 PUMA-split language data |
| `pnpm data:fcc` | Parse official FCC 270 multilingual WEA templates (`.docx` → JSON) |
| `pnpm data:precompute` | Precompute demo alert compose outputs for offline/keyless Demo Mode |
| `pnpm harness` | Run seeded-corruption evaluation harness and emit `data/metrics/verification-metrics.json` |

---

## Data Sources & Vintages

| Dataset | Vintage / Snapshot | Files | Notes |
| --- | --- | --- | --- |
| **Hurricane Ida NYC Flash Flood Emergency** | Sept 1, 2021 (`202109020128-KOKX-WGUS51-FFWOKX`) | `data/demo/alert.json`, `data/demo/raw/` | Retrieved verbatim from Iowa Environmental Mesonet (IEM) archive on 2026-12-13 |
| **U.S. Census ACS Language Data** | ACS 2020–2024 5-Year (`C16001` tract + `B16001` PUMA split) | `data/census/tracts-36.geojson`, `data/census/meta.json` | 5,394 NY tracts (3.62 MB); `B16001` is published at PUMA level (`795P200US`) and above, so tract `C16001` groups are disaggregated using exact 2020 Tract-to-PUMA `B16001` shares |
| **FCC Multilingual WEA Templates** | Official FCC Fillable Templates (retrieved 2026-12-13) | `data/fcc/templates.json`, `data/fcc/summary.json`, `data/fcc/raw/` | 270 templates (18 alert types × 15 language variants); 17 of 18 English templates exceed 90 graphemes; 6 exceed 360 graphemes |
| **Live NWS Alerts** | Real-time (`api.weather.gov/alerts/active`) | `src/core/nws/`, `src/app/api/alerts/` | 60s server cache; `affectedZones` geometry union fallback; `STALE` badge after 10 minutes |
| **Sourced Linguistic Data & Glossaries** | Verified 2026-12-13 | `content/languages/{bn,vi}.json`, `content/glossary/{bn,vi}.json`, `content/must-preserve.json` | Sourced from FCC Vietnamese templates, Unicode CLDR, NYC Emergency Management Bengali guides, BMD/DDM, and Wiktionary; unconfirmed entries marked `needsReview` and excluded from checks |

Full citations and access dates are recorded in [`content/SOURCES.md`](content/SOURCES.md) and [`content/facts.md`](content/facts.md).

---

## Measured Test-Lab Results

- **Run:** `B-009`, 2026-12-13 (run at commit `ee70564`, results in `data/metrics/verification-metrics.json`, cases in `data/harness/cases-{vi,bn}.json`). Writer `gemini-3.5-flash-lite`; checker pinned to `claude:claude-sonnet-5-5`; prompts `p2-2026-12-13`; seed 13; up to 80 planted errors per language. Rates come with 95% Wilson confidence intervals.

| | Vietnamese (answer key: official FCC human translations) | Bengali (answer key: AI drafts that passed, not human-reviewed) |
|---|---|---|
| **Planted errors caught, full gate** | **79 / 80 = 98.8%** (93.3–99.8%) | **37 / 37 = 100%** (90.6–100%) |
| Planted errors caught, rules only | 79 / 80 = 98.8% (93.3–99.8%) | 36 / 37 = 97.3% (86.2–99.5%) |
| **Clean texts wrongly blocked, full gate** | **12 / 18 = 66.7%** (43.7–83.7%) | **0 / 9 = 0%** (0–29.9%) |
| Clean texts wrongly blocked, rules only | 8 / 18 = 44.4% (24.6–66.3%) | 0 / 9 = 0% (0–29.9%) |

- **Every miss is listed:** the single Vietnamese miss is a removed negation in the 911-outage alert (`vi:911_outage_alert:remove_negation`); Bengali had no full-gate misses (the rules alone missed one changed location, Queens County to Kings County, which the AI check caught). Details per case are in the cases files.
- **Why so many Vietnamese false alarms:** most are the character-limit rule. The official FCC Vietnamese templates are longer than a 360-character phone alert, so the gate (correctly, by its rules) refuses them as phone-alert text. That is a finding about the templates, not proof they are wrong translations.
- **Gate changed after this run:** B-009 was measured with the model comparator deciding the hazard check. Since 10:27 ET the shipped gate decides hazard equivalence from the sourced glossary when it can (`DETERMINISTIC_HAZARD = true`). This did not change any of the 26 stored demo verdicts, but these numbers describe the gate as it was when measured.
- **Small samples:** 18 and 9 clean texts give wide intervals; treat these as an honest first measurement, not a guarantee.
- **What the harness measures:** How often the gate blocks 8 classes of seeded errors planted into real alert translations (`remove_negation`, `reverse_direction`, `change_location`, `change_time`, `change_number`, `remove_action`, `change_hazard`, `wrong_hazard_transplant`), and how often it wrongly blocks clean translations. It does not measure how often real translators make mistakes.

---

## Limitations (What Last Mile Cannot Do)

- Not a replacement for certified translators or official alert systems.
- Never sends or transmits alerts; prepares checked drafts for a human alert originator.
- Machine translation in lower-resource languages can be unreliable.
- Fluent text can hide subtle errors, and automated checks can miss them — we publish our misses.
- Catch rates measure detection of seeded errors in real alerts, not naturally occurring mistranslations.
- Population figures are area-weighted Census ACS estimates with 90% margins of error and assume uniform distribution within tracts.
- Census data measures **spoken** English ability, not reading ability.
- Writing and checking use different model families (Gemini writes; OpenAI's open-weight gpt-oss-120b on Groq checks, with Anthropic's Claude Sonnet 5.5 as the fallback when Groq is out of quota; each result records the model that answered). That reduces shared blind spots but does not remove them; the checks are still models, not a human reader.
- United States NWS alerts only.
- `"Passed automated checks"` is not a guarantee of safety.

---

## Repository Layout & Team Coordination

This repository is built in parallel across three strictly disjoint ownership lanes (see [`TEAM.md`](TEAM.md), [`AGENTS.md`](AGENTS.md) / [`CLAUDE.md`](CLAUDE.md), [`GEMINI.md`](GEMINI.md), [`coord/PROGRESS.md`](coord/PROGRESS.md), and [`coord/REPO-MAP.md`](coord/REPO-MAP.md)):

| Role | Owner | Tool | Primary Paths |
| --- | --- | --- | --- |
| **Lane A (Engine)** | Hari | Claude Code (Opus 5.5) | `src/contracts/**`, `src/core/{limits,geo,gate,llm,languages,glossary,security,currency,util}/**`, `src/app/api/**` (except `alerts`), `data/{census,demo}/**`, root configs |
| **Lane B (Product & Eval)** | Svar (`svarpatel-dev`) | Claude Code (Opus 5.5) | `src/app/**` (non-API) + `src/app/api/alerts/**`, `src/components/**`, `src/features/**`, `src/core/{nws,fcc,harness,metrics}/**`, `data/{fcc,harness,metrics}/**`, `tests/{ui,e2e,harness,nws}/**` |
| **Research (Content)** | Pranav (`pranavnaresh11-ui`) | Antigravity | `content/**` (sourced language configs, glossaries, must-preserve rules, fact-checks, copy, sources, submission) |

**Coordination precedence:** `TEAM.md` (overrides & full checklist) > `coord/PROGRESS.md` (short live board) > `coord/STATUS-A.md` / `coord/STATUS-B.md` (optional detailed logs). Full build specification lives in [`docs/BUILD_SPEC.md`](docs/BUILD_SPEC.md).

---

## AI Tools Declaration (`TEAM.md` O-6)

- **Coding (Lanes A & B):** Claude Code with Claude Opus 5.5.
- **Research, fact-checking, & initial scaffold (`A-000`, `A-001`, `A-004`, `A-005`):** Antigravity.
- **Runtime model calls:** Google Gemini API writes the drafts; OpenAI's open-weight gpt-oss-120b on Groq checks them; Anthropic's Claude API is the quota fallback (Sonnet 5.5 checks, Opus 5.5 writes) and the pinned checker for the test-lab numbers. The model that answered is shown in each result.

---

## Team & License

- **Team:** Hari, Svar, Pranav, and research teammates — high school team competing in the Blind Spot Hackathon (Dec 12–13, 2026).
- **License & Data Attribution:** Source code developed during the Blind Spot Hackathon (Dec 12–13, 2026). Public domain U.S. government data from NOAA/NWS, U.S. Census Bureau, and the FCC; historical NWS archive via Iowa Environmental Mesonet; map tiles via OpenFreeMap / © OpenStreetMap contributors; locale metadata via Unicode CLDR.
