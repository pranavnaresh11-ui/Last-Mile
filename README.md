<p align="center"><img src="docs/tutorial/banner.svg" alt="Last Mile: one warning, checked and exported" width="100%"></p>

# Last Mile

**Last Mile checks that the life-saving instruction in an emergency alert, including every "do not", survives translation into the languages people in the warning area actually speak, inside phone-alert character limits. It also publishes how often its own checks miss.**

**[Try it live](https://lastmile-alerts.vercel.app)** · **[Step-by-step tutorial](https://lastmile-alerts.vercel.app/tutorial)** · No account or key needed · Built at the [Blind Spot Hackathon](https://blindspothack.io) (Dec 12–13, 2026), theme **"After the headlines"**

> **Safety boundary:** Last Mile **never sends, issues or transmits alerts.** It prepares checked drafts for a human alert originator. Every exported text begins with `UNOFFICIAL DRAFT, prepared with Last Mile. Not an official alert. Verify against the National Weather Service before sharing.`

| **929,533** | **36.7%** | **19 / 21** | **2** |
| :---: | :---: | :---: | :---: |
| people in the Hurricane Ida warning area with limited English who speak a language other than Spanish (Census estimate, ± 22,008) | of them speak a language with no FCC template, even after 2028 | checks passed on the exported Bengali draft | exports the server refused, as designed |

---

## The result: one warning, checked and exported

This is the output of one real run on the live site (2026-12-13, build `205d2ed`). It is the Hurricane Ida flash flood emergency, written in Bengali inside a 360-character phone alert, approved by a reviewer and exported:

```text
UNOFFICIAL DRAFT, prepared with Last Mile. Not an official alert. Verify against the National Weather Service before sharing.

জরুরি! New York City Metro এলাকায় আকস্মিক বন্যা। অবিলম্বে উঁচু স্থানে যান! 1130 PM EDT পর্যন্ত। বন্যা এলাকা থেকে পালানো বা evacuation order ছাড়া ভ্রমণ করবেন না। প্লাবিত রাস্তায় গাড়ি চালাবেন না, ঘুরে দাঁড়ান।

English back-translation (machine, for the reviewer): Emergency! Flash flood in the New York City Metro area. Go to higher ground immediately! Until 1130 PM EDT. Do not travel except to flee the flood area or an evacuation order. Do not drive on flooded roads, turn around.

Checks: 19/21 passed automated checks. Status: Passed automated checks
```

The raw API results of that run are in [`docs/tutorial/e2e-result.json`](docs/tutorial/e2e-result.json).

---

## How it works, step by step

### Step 1. Open the Hurricane Ida replay

Go to **https://lastmile-alerts.vercel.app**. The Overview shows who the 2021 warning missed and how often our checks miss. Click **Open the Hurricane Ida replay**. This is the real archived National Weather Service warning, clearly labeled DEMO DATA.

<img src="docs/tutorial/1-overview.jpg" alt="Overview page" width="100%">

### Step 2. See who the warning may not reach

Census tracts inside the warning area are shaded by the share of people with potential language-access needs, and the panel lists them with 90% ranges. In the language table, click **Write alert in Bengali**.

<img src="docs/tutorial/2-impact.jpg" alt="Map of the warning area with the impact panel" width="100%">

### Step 3. Write the alert in the Translation Studio

Pick **Phone alert 360** and click **Load precomputed draft and checks**. Gemini wrote this draft in a real run earlier the same day; on the public demo the draft and its AI-check results are stored from that run, and the rule checks re-run on every load (live AI checks run on the **Check** page). The phone preview shows what the recipient sees, and the budget bar counts characters the way phones do (145 of 360).

<img src="docs/tutorial/3-draft.jpg" alt="Translation Studio with the Bengali draft and phone preview" width="100%">

### Step 4. Read the Verification Center

Rule checks run first, with no AI. Then a different model (Claude Sonnet 5.5) translates the draft back without ever seeing the English original, and compares the facts one by one.

<img src="docs/tutorial/4-checks.jpg" alt="Verification Center" width="100%">

| Rule checks (no AI) | Result | AI checks (separate model) | Result |
| --- | :---: | --- | :---: |
| Original has an action | ✅ | Back-translation | ⚠️ |
| Fits the limit | ✅ | Protective action kept | ✅ |
| Safe characters | ⚠️ | Negation kept (meaning) | ✅ |
| Right writing system | ✅ | Direction kept (meaning) | ✅ |
| Numbers match | ✅ | Places kept (meaning) | ✅ |
| Times match | ✅ | Hazard kept (meaning) | ✅ |
| Places kept | ✅ | Times kept (meaning) | ✅ |
| "Do not" kept | ✅ | Numbers kept (meaning) | ✅ |
| Directions not flipped | ✅ | No added instructions | ✅ |
| Hazard named | ✅ | | |
| Required items kept | ✅ | | |
| Approved terms | ✅ | | |

19 of 21 checks passed. The 2 warnings are expected: Bengali needs Unicode SMS encoding, and the back-translator noted 2 words it read literally.

### Step 5. See the gate block a draft that dropped "do not"

Switch to **SMS** and load its draft. To fit a text message, the AI shortened the warning and lost "turn around" and "do not drive into flood water":

```text
জরুরি আকস্মিক বন্যা New York City Metro। উঁচু স্থানে যান। ভ্রমণ করবেন না। 1130 PM EDT পর্যন্ত।
```

| Check | Result | Why |
| --- | :---: | --- |
| "Do not" kept | ❌ | Has 1 negation word, needs 2 |
| Required items kept | ❌ | "Do not travel or drive" is missing |
| Protective action kept | ❌ | Drops "turn around" and "do not drive into flood water" |
| Negation kept (meaning) | ❌ | "Drive into flood water" is no longer negated |

**Export is blocked.**

<img src="docs/tutorial/5-blocked.jpg" alt="Failed checks on the SMS draft" width="100%">

### Step 6. Approve and export the passing draft

Back on **Phone alert 360**, a reviewer works through the checklist, chooses **Approve** and clicks **Prepare export**. The server re-checks the signed pass and that the alert is still current, then returns the draft shown in [The result](#the-result-one-warning-checked-and-exported).

<img src="docs/tutorial/6-export.jpg" alt="Review and export panel with the exported draft" width="100%">

### What the server refused

The same approved draft was sent to the export endpoint twice more. Both were refused, as designed:

| Attempt | Server answer |
| --- | --- |
| NWS cancels the alert (simulated) | Export blocked: the warning is no longer current. No real NWS message was changed. |
| One space added after approval | "This text changed after it was checked, or the check expired. Run the check again." |

---

## More to try

| Page | What to do there |
| --- | --- |
| **Check** (`/check`, "Break it") | Use **Remove a "do not"**, **Flip a direction**, **Change the time**, **Change a number** or **Swap a place** to plant an error, then **Check it**. Nothing you type is stored. |
| **Prepare** (`/prepare`) | Pre-write fast-onset alerts (tornado, extreme wind, earthquake, snow squall) with **Compose and check**. Always labeled SIMULATION; needs live generation, which is off on the public demo. |
| **Alerts** (`/alerts`) | Live NWS alerts (60-second cache) plus the pinned Ida replay |
| **Honesty** (`/honesty`) | Test-lab results with 95% intervals, every miss, rules-only comparison, support badges, limitations and sources |
| **Coverage** (`/coverage`) | Which alert types have an official FCC template or a sourced glossary in each language |
| **Scoreboard** (`/scoreboard`) | Official FCC templates vs. the AI translator, scored by the same checks (95% intervals) |
| **Report** (`/report`) | Load the verification records you downloaded at export and get a printable after-action report |
| **Planned** (`/planned`) | Features not built yet, clearly labeled |

**Live alerts on your own deployment:** follow [Quickstart](#quickstart-local-development), set `GEMINI_API_KEY` plus a checker key (`GROQ_API_KEY` or `ANTHROPIC_API_KEY`), and set `LIVE_GENERATION=on`. The Studio button becomes **Generate and check**. Last Mile still never sends anything: a person copies the approved draft into their own alerting system.

Backup URL: https://last-mile-git-main-pranavnaresh11-uis-projects.vercel.app (may lag behind main).

---

## Supported Languages

Last Mile lists **58 languages**. How much the rule checks can verify depends on how much sourced language data a language has. The badge in the Studio (**Tested**, **Partly tested** or **Untested**) always shows this.

Spanish is already covered by current phone alerts (English and Spanish), but it is included so its drafts can be checked too.

### Fully sourced (13): "do not" and approved-term checks run

Every "do not" word and approved term comes from a cited source: the official FCC multilingual templates, Unicode CLDR, Ready.gov, NYC Emergency Management, or Wiktionary/Wikipedia for Bengali. See [`content/SOURCES.md`](content/SOURCES.md).

| Language | Native name | Code | Script | FCC template | "Do not" words | Direction pairs | Glossary terms | Demo drafts | Measured in test lab |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Arabic | العربية | `ar` | Arabic | Yes | 4 | 2 | 20 | No | No |
| Bengali | বাংলা | `bn` | Bengali | No | 6 | 6 | 14 | Yes | Yes (B-009, AI drafts as answer key) |
| French | Français | `fr` | Latin | Yes | 5 | 2 | 21 | No | No |
| German | Deutsch | `de` | Latin | Yes | 3 | – | 18 | No | No |
| Haitian Creole | Kreyòl ayisyen | `ht` | Latin | Yes | 2 | 2 | 20 | No | No |
| Hindi | हिन्दी | `hi` | Devanagari | Yes | 2 | – | 16 | No | No |
| Italian | Italiano | `it` | Latin | Yes | 2 | – | 17 | No | No |
| Korean | 한국어 | `ko` | Hangul | Yes | 5 | 2 | 20 | No | No |
| Portuguese | Português | `pt` | Latin | Yes | 2 | – | 18 | No | No |
| Russian | Русский | `ru` | Cyrillic | Yes | 2 | 2 | 20 | No | No |
| Spanish | Español | `es` | Latin | Yes | 4 | 2 | 20 | No | No |
| Tagalog (Filipino) | Tagalog | `tl` | Latin | Yes | 3 | – | 18 | No | No |
| Vietnamese | Tiếng Việt | `vi` | Latin | Yes | 4 | 6 | 24 | Yes | Yes (B-009, FCC human answer key) |

"–" means direction pairs are not sourced yet, so that rule check is skipped; the AI checks still compare directions.

### Partial (45): untested, name and writing system only

These languages appear in the language pickers, and the impact estimate marks the ones the Census lists by name as supported. They have no sourced "do not" words, direction pairs or glossary yet, so those rule checks are **skipped**. Only the writing-system, number, time and place checks and the independent AI checks run, and the support badge says **Untested**. Treat every draft in these languages as needing human review by a native reader.

Albanian (Shqip, `sq`) · Amharic (አማርኛ, `am`) · Armenian (Հայերեն, `hy`) · Bulgarian (Български, `bg`) · Cebuano (Cebuano, `ceb`) · Czech (Čeština, `cs`) · Dutch (Nederlands, `nl`) · Georgian (ქართული, `ka`) · Greek (Ελληνικά, `el`) · Gujarati (ગુજરાતી, `gu`) · Hausa (Hausa, `ha`) · Hawaiian (ʻŌlelo Hawaiʻi, `haw`) · Hebrew (עברית, `he`) · Hmong (Hmoob, `hmn`) · Hungarian (Magyar, `hu`) · Igbo (Asụsụ Igbo, `ig`) · Ilocano (Ilokano, `ilo`) · Indonesian (Bahasa Indonesia, `id`) · Kannada (ಕನ್ನಡ, `kn`) · Lithuanian (Lietuvių, `lt`) · Malayalam (മലയാളം, `ml`) · Marathi (मराठी, `mr`) · Navajo (Diné bizaad, `nv`) · Nepali (नेपाली, `ne`) · Pashto (پښتو, `ps`) · Persian (Farsi, Dari) (فارسی, `fa`) · Polish (Polski, `pl`) · Punjabi (ਪੰਜਾਬੀ, `pa`) · Romanian (Română, `ro`) · Samoan (Gagana Samoa, `sm`) · Serbo-Croatian (Srpskohrvatski, `hbs`) · Sinhala (සිංහල, `si`) · Somali (Soomaali, `so`) · Swahili (Kiswahili, `sw`) · Tamil (தமிழ், `ta`) · Telugu (తెలుగు, `te`) · Tigrinya (ትግርኛ, `ti`) · Turkish (Türkçe, `tr`) · Twi (Twi, `tw`) · Ukrainian (Українська, `uk`) · Urdu (اردو, `ur`) · Uzbek (Oʻzbekcha, `uz`) · Wolof (Wolof, `wo`) · Yiddish (ייִדיש, `yi`) · Yoruba (Èdè Yorùbá, `yo`)

**Not yet supported:** Chinese, Japanese, Thai, Lao, Khmer and Burmese. They are written without spaces between words, and the rule checks cannot split them into words yet.

To add or upgrade a language, add `content/languages/<code>.json` and `content/glossary/<code>.json` with a source for every item (see [`content/README.md`](content/README.md)); `/api/health` lists any file that fails to load.

---

## The Problem ("After the headlines")

- **Hurricane Ida (Sept 2021):** National Weather Service (NWS) alerts in New York went out only in English and Spanish. The New York Attorney General reported in March 2022 that *"the storm caused 18 deaths in New York, and the majority of those individuals were of Asian descent and did not speak or had limited proficiency in English or Spanish."* (A 2025 NY AG release separately cites *13 lives in New York City*; state and city counts are never merged.)
- **The headline faded; the gap did not:** Phone alerts (Wireless Emergency Alerts, WEA) are still currently issued in English and Spanish, while TV and radio alerts are usually English-only (GAO-26-107680, Jan 2026). In January 2025, the FCC adopted pre-translated WEA templates for **18 alert types** in **13 written languages** plus English and ASL video, then went nearly ten months without publishing the rule; carriers have until **June 12, 2028** to support them (FCC DA 25-1078), alerting authorities are not required to use them, templates only display in the phone's default language, and major languages such as **Bengali** have no FCC template at all.
- **Scale of language-access needs:** Per primary U.S. Census Bureau ACS 2020–2024 5-year Detailed Table `B16001`, **27,139,643** U.S. residents age 5+ (**8.58%**) speak English less than "very well" (including 57.7% of Vietnamese speakers, 53.4% of Khmer speakers, 51.2% of Chinese speakers, 50.5% of Korean speakers, and 41.5% of Bengali speakers).
- **The verification blind spot:** Translators already exist (NWS uses LILT AI translation for web/radio products across 30+ offices — which paused in April 2025 when the contract lapsed; commercial notification platforms embed machine translation). A 2026 ACL workshop survey found U.S. emergency managers often lack insight into automated translation quality. **We found no free tool** that estimates who inside an active warning polygon has potential language-access needs, composes drafts inside phone-alert character limits, checks deterministically and independently that the life-saving instruction survived, and publishes its own miss rate.

---

## Who Else Works on This (What We Looked For and Found Missing)

We looked for any free tool that takes a live National Weather Service alert, estimates who in the warning area may not understand English or Spanish, composes the alert inside phone-alert character limits, and **checks that the life-saving instruction survived translation, with a published miss rate**. We found none. Full table with sources: [`content/copy/competitors.md`](content/copy/competitors.md).

| Existing effort | What it leaves open |
| --- | --- |
| NWS + LILT AI translation (30+ offices, web and weather radio) | Not used for phone alerts (GAO-26-107680); no public verification gate; paused in April 2025 when the contract lapsed |
| FCC multilingual WEA templates (18 alert types, 13 languages) | Not required on carriers until June 12, 2028; fixed boilerplate; leaves out languages such as Bengali (about 73,101 speakers with potential language-access needs inside the Ida warning area) |
| Commercial suites (Futuri BEACON, Everbridge, AlertMedia) | Machine translation without a published miss rate or open proof that negations and protective actions survived |
| Research (Guidehouse 2024; University of Illinois / AIES 2026) | Studies, not a live, free composing-and-checking tool |
| Human translation agencies | High quality, but not real-time in fast emergencies and not free for small counties or community groups |

---

## Key Capabilities & Operational Split

- **Fast-onset alerts (Tornado, Extreme Wind, Earthquake, Snow Squall):** Prepared *before* an event inside **Preparedness Mode** (`/prepare`), always labeled `SIMULATION` and never exportable as live alerts.
- **Longer-fuse alerts (Flash Flood, Hurricane, Storm Surge, Wildfire, Boil Water):** Handled through the live alert → impact map → Translation Studio → Verification Center → human review → Relay & Review Pack export workflow.
- **Character limits & formats:** Phone alerts allow up to **360 characters** (47 CFR § 10.430); some older network parts only carry **90 characters** (which the FCC proposed retiring in June 2026, FCC 26-38). Last Mile tests both — plus **SMS** (2-segment budget, 160 GSM-7 / 70 UCS-2), **30-second radio scripts**, and **600-character printable flyers** — with a live phone cutoff preview showing the exact words a legacy handset would truncate.
- **Honesty Center (`/honesty`) & Break-It Lab (`/check`):** Publishes full test-lab results (including every missed corruption), rules-only ablation, per-language support badges (`tested` / `partly_tested` / `untested`), prior art comparison, limitations, primary sources, and a live sandbox where judges can plant errors and watch the gate catch or miss them.
- **Planned features (`/planned`):** Only what is not built is labeled **Planned**, with no dead buttons: hosted accounts, agency roles and a shared database, and age/disability measures beyond New York State. The same page lists what was planned earlier and is now built (coverage matrix, scoreboard, browser-local translation memory, file-based review packages, after-action reports, HumanReadback forms).

---

### Added in the final hour (advisory, clearly labeled)
- **Advisory second reading** (`/check`): a third model family (OpenAI's open-weight gpt-oss-120b on Groq) back-translates the checked text. It is shown beside the result and is **not part of the verdict and not measured** in the test lab.
- **Advisory source check** (alert page and `/check`): a model reviews the English source alert for missing or contradictory instructions. **Advisory only**, not part of the verdict, not measured.
- **Bengali practice drill** (`/prepare/library/drills`): practice with the 14 sourced Bengali glossary terms, for a language with no FCC template. Labeled **"Practice drill, not native-reviewed."**
- Still planned (not built): hosted accounts and a shared database; nationwide age and disability measures.

---

## Tech Stack

- **Framework:** Next.js `16.5.1` (App Router, `src/` layout, TypeScript strict), React `19.3.1`, pnpm `12.29.0`
- **UI & Visualization:** Tailwind CSS `4.3.3`, shadcn/ui, MapLibre GL JS (OpenFreeMap / OpenStreetMap fallback), Recharts
- **Geospatial & Validation:** `@turf/turf`, `zod` `4.6.7`, `@noble/hashes`, `Intl.Segmenter`
- **Model Layer (`TEAM.md` O-1):** server-only, two model families. Google **Gemini API** writes (`gemini-3.5-flash-lite`). On the deployed site the checker (extractor, back-translation, comparator) is pinned to Anthropic's **Claude Sonnet 5.5** (`LLM_VERIFIER_MODEL=claude:claude-sonnet-5-5`, shown by `/api/health`), the same checker as the test-lab run. Without that pin, the code defaults to OpenAI's open-weight `gpt-oss-120b` on **Groq** when a Groq key is set, with Claude as the out-of-quota fallback (Sonnet 5.5 for the checker, Opus 5.5 for the writer). On the deployed site Groq only powers the advisory second reading. Each result records the model that actually answered.
- **State & Testing:** TanStack Query, Zustand, Vitest, Playwright
- **Deployment:** Vercel (serverless Node runtime; no database, no auth, no Redis — verification state travels in server-signed HMAC tokens)

---

## Quickstart (Local Development)

### Prerequisites
- Node.js 20+ (LTS) and `pnpm` (`corepack enable`)

### Install & Run
```bash
git clone https://github.com/svarpatel-dev/Last-Mile.git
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
| `GROQ_API_KEY` | No | Groq API key (server-only). Default checker `groq:openai/gpt-oss-120b` unless `LLM_VERIFIER_MODEL` pins another (the deployed site pins Claude Sonnet 5.5); also the advisory second reading |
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
| **U.S. Census ACS Language Data** | ACS 2020–2024 5-Year (`C16001` tract + `B16001` PUMA split) | `data/census/tracts-36.geojson`, `data/census/meta.json` | 5,394 NY tracts (4.0 MB); `B16001` is published at PUMA level (`795P200US`) and above, so tract `C16001` groups are disaggregated using exact 2020 Tract-to-PUMA `B16001` shares |
| **FCC Multilingual WEA Templates** | Official FCC Fillable Templates (retrieved 2026-12-13) | `data/fcc/templates.json`, `data/fcc/summary.json`, `data/fcc/raw/` | 270 templates (18 alert types × 15 language variants); 17 of 18 English templates exceed 90 graphemes; 6 exceed 360 graphemes |
| **Live NWS Alerts** | Real-time (`api.weather.gov/alerts/active`) | `src/core/nws/`, `src/app/api/alerts/` | 60s server cache; `affectedZones` geometry union fallback; `STALE` badge after 10 minutes |
| **Sourced Linguistic Data & Glossaries** | Verified 2026-12-13 | `content/languages/*.json` (58), `content/glossary/*.json` (13), `content/must-preserve.json` | 13 fully sourced languages from the FCC multilingual templates, Unicode CLDR, NYC Emergency Management Bengali guides, BMD/DDM and Wiktionary; 45 partial languages carry only name, script and digits (see [Supported Languages](#supported-languages)); unconfirmed entries marked `needsReview` and excluded from checks |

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
- **Why so many Vietnamese false alarms:** 3 of the 12 fail only because the official FCC template is longer than a 360-character phone alert. The other 9 are flagged by other checks (9 of 18 clean texts, 50%), mostly the AI meaning checks (hazard, protective action, direction); 5 of those 9 are also over 360 characters. With rules only, all 8 false alarms are texts over 360 characters. Each is listed on the Honesty page. Official FCC translations are the answer key, so these are false alarms by our gate, not proof the translations are wrong.
- **Gate changed after this run:** B-009 was measured with the model comparator deciding the hazard check. Since 10:27 ET the shipped gate decides hazard equivalence from the sourced glossary when it can (`DETERMINISTIC_HAZARD = true`). This did not change any of the 26 stored demo verdicts, but these numbers describe the gate as it was when measured.
- **Small samples:** 18 and 9 clean texts give wide intervals; treat these as an honest first measurement, not a guarantee. The 9 Bengali clean texts are the AI drafts that passed the gate when composed (9 of 19; 10 were dropped), so 0 of 9 wrongly blocked is by construction, not evidence of a low false-alarm rate.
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
- Writing and checking use different model families (Gemini writes; Anthropic's Claude Sonnet 5.5 checks on this site, the same checker that produced our test-lab numbers; the code also supports OpenAI's open-weight gpt-oss-120b on Groq as the checker; each result records the model that answered). That reduces shared blind spots but does not remove them; the checks are still models, not a human reader.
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
| **UI support** | apalwai (`aspalwai`) | OpenAI Codex | UI fixes on screens assigned by Lane A, on separate `ui/codex-*` branches |

**Coordination precedence:** `TEAM.md` (overrides & full checklist) > `coord/PROGRESS.md` (short live board) > `coord/STATUS-A.md` / `coord/STATUS-B.md` (optional detailed logs). Full build specification lives in [`docs/BUILD_SPEC.md`](docs/BUILD_SPEC.md).

---

## AI Tools Declaration (`TEAM.md` O-6)

- **Coding (Lanes A & B, including the UI):** Claude Code with Claude Opus 5.5 (plus Claude Fable 5.2 for end-to-end bug-fix and judge-style testing passes); OpenAI Codex assisted with some UI work.
- **Research, fact-checking, & initial scaffold (`A-000`, `A-001`, `A-004`, `A-005`):** Antigravity.
- **Runtime model calls:** Google Gemini (`gemini-3.5-flash-lite`) writes the drafts; Anthropic's Claude Sonnet 5.5 checks them on the deployed site, the same checker that produced our test-lab numbers. The code also supports OpenAI's open-weight gpt-oss-120b on Groq as the checker. The model that answered is shown in each result.

---

## Team & License

- **Team (4):** Hari, Svar, Pranav, and apalwai (`aspalwai`, UI work with OpenAI Codex) — high school team competing in the Blind Spot Hackathon (Dec 12–13, 2026).
- **License & Data Attribution:** Source code developed during the Blind Spot Hackathon (Dec 12–13, 2026). Public domain U.S. government data from NOAA/NWS, U.S. Census Bureau, and the FCC; historical NWS archive via Iowa Environmental Mesonet; map tiles via OpenFreeMap / © OpenStreetMap contributors; locale metadata via Unicode CLDR.
