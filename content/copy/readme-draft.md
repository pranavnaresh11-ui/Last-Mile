> **Note for Lane B (`B-016`):** Draft README text saved here under `content/copy/` for reference when Lane B owns and writes root `README.md` after checkpoint C4. Remember to: (1) fill exact measured harness metrics from `data/metrics/verification-metrics.json` and the live Claude verifier model ID from `/api/health`; (2) note 269 of 270 FCC rows are usable (no Spanish Tornado Warning text in FCC `.docx`); (3) list actual verified linguistic sources (FCC templates, Ready.gov Vietnamese, Unicode CLDR, English & Bengali Wiktionary, Bengali & English Wikipedia — NOT NYC Emergency Management / BMD / DDM); (4) list "Second back-translator" (matching `/planned`), not "second-vendor back-translator".

# Last Mile

> **Last Mile checks that the life-saving instruction — including every "do not" — survives translation into the languages people in a warning area actually speak, inside phone-alert character limits, and publishes how often its own checks miss.**

*Built during the [Blind Spot Hackathon](https://blindspothack.io) (Dec 12–13, 2026) — theme: **"After the headlines."***

> **Important safety boundary:** Last Mile **never sends, issues, or transmits alerts.** It prepares checked drafts for a human alert originator. Every exported text block begins with:
> `UNOFFICIAL DRAFT, prepared with Last Mile. Not an official alert. Verify against the National Weather Service before sharing.`

---

## Live Demo

- **Production URL:** https://lastmile-alerts.vercel.app
- **Demo Mode (no login, no API key required):** Opens directly to a real, labeled **DEMO DATA** historical replay of the **September 1, 2021 Hurricane Ida New York City Flash Flood Emergency** (`demo-ida-nyc-2021`), with real National Weather Service warning polygon, Census ACS 2020–2024 tract impact estimates, and verification checks.

---

## The Problem ("After the headlines")

- **Hurricane Ida (Sept 2021):** National Weather Service (NWS) alerts in New York went out only in English and Spanish. The New York Attorney General reported in March 2022 that *"the storm caused 18 deaths in New York, and the majority of those individuals were of Asian descent and did not speak or had limited proficiency in English or Spanish."* (A 2025 NY AG release separately cites *13 lives in New York City*; state and city counts are never merged.)
- **The headline faded; the gap did not:** Phone alerts (Wireless Emergency Alerts, WEA) are still currently issued in English and Spanish, while TV and radio alerts are usually English-only (GAO-26-107680, Jan 2026). In January 2025, the FCC adopted pre-translated WEA templates for **18 alert types** in **13 written languages** plus English and ASL video (note: the official FCC `.docx` contains no Spanish Tornado Warning text — both Spanish tornado rows contain Tornado Emergency text, leaving 269 of 270 rows usable), then went nearly ten months without publishing the rule; carriers have until **June 12, 2028** to support them (FCC DA 25-1078), alerting authorities are not required to use them, templates only display in the phone's default language, and major languages such as **Bengali** have no FCC template at all.
- **Scale of language-access needs:** Per primary U.S. Census Bureau ACS 2020–2024 5-year Detailed Table `B16001`, **27,139,643** U.S. residents age 5+ (**8.58%**) speak English less than "very well" (including 57.7% of Vietnamese speakers, 53.4% of Khmer speakers, 51.2% of Chinese speakers, 50.5% of Korean speakers, and 41.5% of Bengali speakers).
- **The verification blind spot:** Translators already exist (NWS uses LILT AI translation for web/radio products across 30+ offices — which paused in April 2025 when the contract lapsed; commercial notification platforms embed machine translation). A 2026 ACL workshop survey found U.S. emergency managers often lack insight into automated translation quality. **We found no free tool** that estimates who inside an active warning polygon has potential language-access needs, composes drafts inside phone-alert character limits, checks deterministically and independently that the life-saving instruction survived, and publishes its own miss rate.

---

## Why Last Mile Is Not an LLM Wrapper

1. **Pure geospatial Census math (no AI):** Intersects warning polygons against Census tract geometries joined to ACS 2020–2024 5-year language data (`src/core/geo/`) to estimate residents with potential language-access needs, separate Spanish, rank non-English/Spanish languages, and compute the **template gap** (% speaking a language with no FCC template even after 2028) with 90% margins of error.
2. **Deterministic rule-based verification gate first (no AI):** Grapheme-cluster length (`Intl.Segmenter`), GSM-7 vs. UCS-2 encoding, Unicode script verification, exact numbers and times (with native-digit normalization), verbatim Latin place names, sourced per-language negation word lists, opposite-direction polarity guard, per-alert-type must-preserve checklists, and sourced emergency glossaries.
3. **Independent verifier architecture (different model families):** The model that writes a draft **never** grades it. Google Gemini (`gemini-3.5-flash-lite`) writes draft translations; Anthropic's Claude Sonnet 5.5 (`claude:claude-sonnet-5-5`) checks them on the deployed site, the same checker that produced our test-lab numbers. The code also supports OpenAI's open-weight `gpt-oss-120b` on Groq as the checker, with Claude as the quota fallback; writer and checker are never the same model. The checker receives **only** the target-language text (never the English source), back-translates it literally, extracts structured facts, and compares them in a fresh context — including a `no_added_instruction` check. The UI and `/api/health` show which model actually answered.
4. **The server, not the browser, decides what can be exported:** Any edit clears the checks. When a draft passes, the server issues a signed pass for that exact text (`src/core/security/`). Export re-checks that pass, that the text is unchanged, the rules, and that the weather service has not updated, cancelled or expired the alert.
5. **Measured against an official human answer key:** Our seeded-corruption test lab evaluates the gate on official FCC human Vietnamese templates (and Bengali drafts), publishing exact catches, misses, false alarms, 95% Wilson confidence intervals, and **rules-only vs. full-gate ablation**: 79 of 80 planted Vietnamese errors caught (1 miss, 12 of 18 clean texts flagged) and 37 of 37 Bengali errors caught (0 of 9 flagged).

---

## Key Capabilities & Operational Split

- **Fast-onset alerts (Tornado, Extreme Wind, Earthquake, Snow Squall):** Prepared *before* an event inside **Preparedness Mode** (`/prepare`), always labeled `SIMULATION` and never exportable as live alerts.
- **Longer-fuse alerts (Flash Flood, Hurricane, Storm Surge, Wildfire, Boil Water):** Handled through the live alert → impact map → Translation Studio → Verification Center → human review → Relay & Review Pack export workflow.
- **Character limits & formats:** Phone alerts allow up to **360 characters** (47 CFR § 10.430); some older network parts only carry **90 characters** (which the FCC proposed retiring in June 2026, FCC 26-38). Last Mile tests both — plus **SMS** (2-segment budget, 160 GSM-7 / 70 UCS-2), **30-second radio scripts**, and **600-character printable flyers** — with a live phone cutoff preview showing the exact words a legacy handset would truncate.
- **Honesty Center (`/honesty`) & Break-It Lab (`/check`):** Publishes full test-lab results (including every missed corruption), rules-only ablation, per-language support badges (`tested` / `partly_tested` / `untested`), prior art comparison, limitations, primary sources, and a live sandbox where judges can plant errors and watch the gate catch or miss them.
- **Planned features (`/planned`):** Explicitly labeled **Planned** with no dead buttons.

---

## Tech Stack, Quickstart & Environment Variables

- **Stack:** Next.js `16.5.1` (App Router, strict TypeScript), React `19.3.1`, Tailwind CSS `4.3.3`, shadcn/ui, MapLibre GL JS, Recharts, `@turf/turf`, `zod` `4.6.7`, `@noble/hashes`, TanStack Query, Zustand, Vitest, Playwright, Google Gemini API + Groq-hosted OpenAI open-weight `gpt-oss-120b` + Anthropic Claude API fallback (server-only).
- **Local run:** `pnpm install`, `cp .env.example .env.local`, set `VERIFY_SIGNING_SECRET` (`openssl rand -base64 32`), `GEMINI_API_KEY`, `GROQ_API_KEY`, `ANTHROPIC_API_KEY`, and `NWS_USER_AGENT`, then `pnpm dev`. Without API keys, Demo Mode still works cleanly with precomputed results and live model checks show `skip` (`needs_human`).
- **Scripts:** `pnpm check`, `pnpm build`, `pnpm test`, `pnpm test:e2e`, `pnpm data:demo`, `pnpm data:census`, `pnpm data:fcc`, `pnpm data:precompute`, `pnpm harness`.

---

## Data Sources & Vintages

- **Hurricane Ida NYC Flash Flood Emergency:** Sept 1, 2021 (`202109020128-KOKX-WGUS51-FFWOKX`), Iowa Environmental Mesonet archive (`data/demo/alert.json`).
- **U.S. Census ACS 2020–2024 5-Year (`C16001+B16001_puma_split`, plus `B16002` households):** 5,394 NY tracts (`data/census/tracts-36.geojson`) plus nationwide county fallback (`A-014`). Hurricane Ida NYC polygon final demo impact (`data/demo/impact.json`): 929,533 ± 22,008 non-Spanish LEP residents, 341,820 ± 5,934 (36.7%, rounded down) with no FCC template, 473,330 ± 6,959 limited-English households.
- **FCC Multilingual WEA Templates:** 270 parsed rows (269 usable; no Spanish Tornado Warning text in FCC source `.docx`, `data/fcc/templates.json`).
- **Live NWS Alerts:** `api.weather.gov/alerts/active` (60s cache, `affectedZones` fallback).
- **Linguistic Data:** `content/languages/{bn,vi}.json`, `content/glossary/{bn,vi}.json`, `content/must-preserve.json`, `content/SOURCES.md`.

---

## Measured Test-Lab Results

*(Copy exact measured metrics from `data/metrics/verification-metrics.json` in `B-016` — never retype or round up.)*

---

## Limitations, AI Tools & License

- **Limitations:** See `COPY.limitations` (`src/contracts/copy.ts`) and `content/copy/method.md`.
- **AI Tools (`TEAM.md` O-6):** Coding/research agents: Claude Code with Claude Opus 5.5 built Lanes A and B; Antigravity was used for research and the initial scaffold (`A-000`, `A-001`, `A-004`, `A-005`). Deployed app models: Google Gemini (`gemini-3.5-flash-lite`) writes draft translations; Anthropic's Claude Sonnet 5.5 (`claude:claude-sonnet-5-5`) checks them on the deployed site, the same checker that produced our test-lab numbers. The code also supports OpenAI's open-weight `gpt-oss-120b` on Groq as the checker, with Claude as the quota fallback; writer and checker are never the same model (the UI and `/api/health` show which model actually answered).
- **License & Event:** Built during the Blind Spot Hackathon, Dec 12 to 13, 2026.
