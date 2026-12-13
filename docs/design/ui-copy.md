# Last Mile — Final User-Facing UI Copy (`docs/design/ui-copy.md`)

> **Owner:** Research (`R-B-12`, Svar's `10:00 ET [PLAN]` in `coord/B-to-A.md`).
> **Style rules:** Sentence case, plain language, short direct sentences, zero internal identifiers in user-facing surfaces (no env vars, file paths, Census table codes, API routes, or code names outside the **For engineers** appendix). Strictly obeys `AGENTS.md` §7–8 and `TEAM.md` O-1.

---

## 1. Overview Hero & 3-Step Story (from current served results)

### Hero
- **Eyebrow badge:** `Emergency alert verification`
- **Headline:** `Check that every "do not" survives translation.`
- **Subhead:** `Last Mile checks whether a translated emergency alert keeps its life-saving instructions inside phone-alert character limits, and shows how often its own checks miss.`
- **Primary CTA:** `Open Hurricane Ida replay`
- **Secondary CTA:** `Browse live US alerts`
- **Safety boundary line (under CTAs):** `Last Mile never sends or transmits alerts. It prepares checked drafts for a human alert originator.`

### 3-Step Story (current served demo results — never hard-code which language passes in code)
1. **See who an alert misses**
   - **Title:** `Estimate who inside the warning area needs another language`
   - **Body:** `Load a live National Weather Service warning or the September 1, 2021 Hurricane Ida New York City replay. Inside that warning area, an estimated 929,533 residents (range 907,524 to 951,541) have potential language-access needs outside English and Spanish — and 36.7% speak a language with no federal pre-translated template even after June 2028, led by an estimated 73,101 Bengali speakers (range 70,298 to 75,903).`
2. **Catch dropped instructions before anyone shares a draft**
   - **Title:** `Two layers of checks, plus a hard block when meaning changes`
   - **Body:** `Deterministic rules run first with no AI — checking length, writing system, numbers, times, places, negation words, direction opposites, and approved emergency terms. A separate checking model from a different model family then translates the draft back into English without ever seeing the original. In the current replay, the gate blocks every Bengali draft because the translation dropped "turn around" and narrowed "do not drive into flood water" to "do not drive." When a draft keeps every required meaning — such as the current Vietnamese 360-character phone alert and radio drafts — it passes automated checks for human review.`
3. **Require a human reviewer and block stale alerts**
   - **Title:** `Export stays locked until checks pass and the alert is still current`
   - **Body:** `Any edit clears verification immediately. Before export opens, the server re-checks the text and confirms the National Weather Service has not updated, cancelled, or expired the warning. Every exported draft is clearly marked unofficial.`

### Current-state callout (if metrics are still running)
- `Test run in progress. Exact catch rates, false alarms, and every missed error will appear on Analytics & Testing as soon as the evaluation finishes.`

---

## 2. Analytics & Testing / Honesty Page

### Lead section: What we test
- **Heading:** `How we test our own checks`
- **Subhead:** `We plant deliberate errors into real emergency alert translations and measure how often our checks catch them — and how often they wrongly block a clean translation.`
- **Scope note:** `This test measures how reliably our checks catch planted errors in real alerts. It does not measure how often real translators make mistakes.`
- **Pending metrics banner (shown until the live evaluation file is populated):** `We will publish every miss; test run pending.`
- **Benchmarks summary:**
  - **Vietnamese (official human answer key):** `Tested against official federal human translations across 18 alert types, with 8 classes of planted errors.`
  - **Bengali (machine-draft benchmark):** `No federal template exists for Bengali, so clean baseline texts come from machine drafts that passed automated checks and are not professionally reviewed.`
  - **Ablation:** `We report rules-only results alongside the full two-layer gate so you can see what deterministic rules catch on their own.`

### Single unified Limitations list (plain language, zero internal names)
Use this exact list everywhere limitations appear:
1. Not a replacement for certified translators or official alert systems.
2. Last Mile never sends or transmits alerts; it prepares checked drafts for a human alert originator.
3. Machine translation in lower-resource languages can be unreliable.
4. Fluent text can hide subtle errors, and automated checks can miss them. We will publish every miss (test run pending until the evaluation completes).
5. Catch rates measure planted errors in real alerts, not naturally occurring translator mistakes.
6. Population figures are Census estimates with margins of error and assume people are spread evenly across each Census area.
7. Census data measures spoken English ability, not reading ability.
8. Writing and checking use different model families (Google Gemini writes; OpenAI's open-weight model on Groq checks when quota is available, and Anthropic's Claude takes over when a quota runs out — with Claude Sonnet currently pinned for both the live site and evaluation run so published metrics match what you use). Different model families reduce shared blind spots but do not remove them; the checks are still models, not a human reader.
9. United States National Weather Service alerts only.
10. "Passed automated checks" is not a guarantee of safety.

### Sources (render as clean linked titles — no raw URLs in body prose)
- [New York Attorney General — Call for Multilingual Weather Alerts (March 2022)](https://ag.ny.gov/press-release/2022/attorney-general-james-calls-national-weather-service-increase-language) — 18 deaths in New York State during Hurricane Ida; alerts issued only in English and Spanish.
- [New York Attorney General — Demand for FCC Multilingual Alerts (2025)](https://ag.ny.gov/press-release/2025/attorney-general-james-demands-fcc-expand-multilingual-emergency-alerts) — 13 lives lost in New York City (kept distinct from the state total) and the rule publication delay.
- [U.S. GAO — Multilingual Weather Alerts Report (GAO-26-107680, Jan 2026)](https://www.gao.gov/products/GAO-26-107680) — phone alerts issued in English and Spanish without AI translation; TV and radio alerts remain predominantly English-only.
- [FCC Wireless Emergency Alert Length Rules (47 CFR § 10.430)](https://www.ecfr.gov/current/title-47/part-10/subpart-D) — 360-character phone-alert maximum and 90-character legacy fallback.
- [FCC Multilingual WEA Compliance Order (DA 25-1078)](https://docs.fcc.gov/public/attachments/DA-25-1078A1.txt) — June 12, 2028 carrier compliance deadline for 13 written languages.
- [FCC Official Multilingual Fillable Alert Templates](https://www.fcc.gov/sites/default/files/FillableAlertTemplates-WEA-MultilingualOrder.docx) — 18 alert types across 13 languages plus English (269 usable templates; Spanish Tornado Warning text is absent from the federal file).
- [FCC Proposal to Retire 90-Character Phone Alerts (FCC 26-38, June 2026)](https://docs.fcc.gov/public/attachments/FCC-26-38A1.pdf) — proposed phase-out of legacy 90-character versions.
- [NOAA/NWS May 2013 Oklahoma Service Assessment (Section 4.5)](https://www.weather.gov/media/publications/assessments/13oklahoma_tornadoes.pdf) — documented impacts on Spanish-speaking residents and gaps in non-English warnings.
- [Disaster Linguicism — Language in Society (Uekusa, 2019; citing Aguirre, 1988)](https://www.cambridge.org/core/journals/language-in-society/article/disaster-linguicism-linguistic-minorities-in-disasters/64F90D7B92E953BC719B0080986DD821) — 1987 Saragosa, Texas tornado warning breakdown.
- [U.S. Census Bureau — American Community Survey 2020–2024 5-Year Language Data](https://www2.census.gov/programs-surveys/acs/summary_file/2024/table-based-SF/data/5YRData/) — population with potential language-access needs (speak English less than "very well") and limited-English households.
- [National Weather Service Web API](https://www.weather.gov/documentation/services-web-api) — live active alerts and forecast zone geometries.
- [Iowa Environmental Mesonet Archive](https://mesonet.agron.iastate.edu/api/1/nwstext/202109020128-KOKX-WGUS51-FFWOKX) — September 1, 2021 Hurricane Ida New York City Flash Flood Emergency record.
- [Unicode CLDR](https://github.com/unicode-org/cldr) & [Ready.gov Vietnamese Flood Guide](https://www.ready.gov/vi/floods) — day-period markers, native digits, and verified emergency terminology.

### For engineers (collapsible appendix at the bottom of Analytics & Testing)
- **Data tables & interpolation:** Tract and county groups from ACS 2020–2024 5-year `C16001` disaggregated using 2020 Tract-to-PUMA `B16001` shares (`C16001+B16001_puma_split`); household totals from `B16002`; New York tract geometries from TIGER/Line 2024 with nationwide county fallback outside tract-loaded states.
- **Character counting & signing:** Grapheme clusters counted with `Intl.Segmenter`; SMS segments use GSM-7 (160/153) vs. UCS-2 (70/67). Passed results carry a server-signed HMAC-SHA256 verification token tied to the NFC-normalized SHA-256 text hash, format, and alert version; export re-verifies token, rules, and live NWS alert currency (`UpdateLock`).
- **Runtime model wiring:** Live status and active model IDs are exposed at `/api/health`. Primary order per `TEAM.md` O-1: `GEMINI_API_KEY` (`gemini-3.5-flash-lite`) writes; `GROQ_API_KEY` (`groq:openai/gpt-oss-120b`) checks; `ANTHROPIC_API_KEY` (`claude:claude-sonnet-5-5`) handles quota fallback or pinned evaluation runs via `LLM_VERIFIER_MODEL`.

---

## 3. "Why blocked" Callout Templates (per failing rule)

Use sentence case. Show the **Headline** in bold and the **Action** underneath.

| Check ID | Headline | Action guidance |
| --- | --- | --- |
| `source_has_instruction` | Original alert has no clear protective action | Add or select an alert with a clear instruction telling people what to do before translating. |
| `char_limit` | Draft is too long for this channel | Shorten background details so the full message fits; keep the protective action, hazard, location, and every "do not." |
| `encoding` | Draft contains hidden or broken characters | Remove invisible control, zero-width, or broken characters so phones do not drop or garble the text. |
| `script` | Draft is not in the expected writing system | Rewrite the message in the target language's standard script (keeping place names and agencies verbatim). |
| `numbers` | A number from the original is missing, changed, or added | Match every number from the English alert exactly (such as wind speeds, phone numbers, or durations). |
| `times` | An expiration time or AM/PM marker does not match | Keep the exact clock time and AM/PM meaning (or equivalent 24-hour time) from the original alert. |
| `location` | A place name from the original is missing | Keep every county, city, borough, or landmark name from the English alert unchanged. |
| `negation_marker` | A "do not" warning was dropped | Restore the negation word so the alert never tells people to do the dangerous action. |
| `polarity` | A direction was flipped or left out | Check words like higher/lower, inside/outside, or away/toward so the draft points people in the safe direction. |
| `hazard_term` | The hazard is missing or named as a different hazard | Use the approved term for this exact hazard and remove any unrelated hazard name. |
| `must_preserve` | A required safety item for this alert type is missing | Restore the missing required item (hazard, action, negation, or expiration time) before exporting. |
| `glossary` | An approved emergency term is missing | Use the sourced emergency term for this phrase so meaning stays consistent and clear. |
| `back_translation` | Independent back-translation could not run | The checking model did not return a back-translation; a human reviewer must verify the text before sharing. |
| `fact_protective_action` | Protective action changed or went missing in back-translation | Restore every protective instruction from the English alert (such as "turn around" or "move to higher ground"). |
| `fact_negation` | A "do not" meaning was lost or weakened in back-translation | Make sure every prohibition keeps its full scope (for example, "do not drive into flood water," not just "do not drive"). |
| `fact_direction` | Direction meaning changed in back-translation | Clarify where people should move or stay away from so the back-translation matches the original direction. |
| `fact_location` | Place meaning changed in back-translation | Keep exact place names intact so the back-translation identifies the same warning area. |
| `fact_hazard` | Hazard meaning changed in back-translation | Make sure the translated hazard matches the exact threat and urgency in the original warning. |
| `fact_time` | Timing meaning changed in back-translation | Check expiration times and time windows so the back-translation matches the original schedule. |
| `fact_numbers` | Numeric detail changed in back-translation | Verify every quantity, speed, or phone number so nothing shifted during translation. |
| `no_added_instruction` | Draft added an instruction not in the original alert | Remove any extra advice or command that the National Weather Service did not issue. |
| `alert_current` | Alert is no longer current | The National Weather Service updated, cancelled, or expired this warning. Load the latest alert before exporting. |

---

## 4. Human-Readable Labels for Raw Enums

Never display snake_case keys directly to users.

### Direction pairs (`directionPairs[].id`)
- `higher_lower` → `Higher vs. lower ground`
- `north_south` → `North vs. south`
- `east_west` → `East vs. west`
- `inside_outside` → `Inside vs. outside`
- `upstairs_downstairs` → `Upstairs vs. downstairs`
- `toward_away` → `Toward vs. away from`

### Must-preserve items (`must-preserve.json` `itemId`)
- `hazard_flash_flood` → `Flash flood hazard`
- `hazard_tornado` → `Tornado hazard`
- `hazard_thunderstorm` → `Severe thunderstorm hazard`
- `hazard_hurricane` → `Hurricane hazard`
- `hazard_storm_surge` → `Storm surge hazard`
- `emergency_level` → `Emergency severity wording`
- `do_not_travel_or_drive` → `"Do not travel / drive" warning`
- `do_not_go_outside` → `"Do not go outside" warning`
- `do_not_drink_unboiled` → `"Do not drink unboiled water" warning`
- `do_not_return` → `"Do not return" warning`
- `do_not_delay` → `"Do not delay" warning`
- `no_action_required` → `"No action required" notice`
- `move_higher_ground` → `"Move to higher ground" instruction`
- `take_shelter` → `"Take shelter" instruction`
- `take_cover` → `"Take cover" instruction`
- `interior_room_or_basement` → `Interior room or basement guidance`
- `stay_away_from_windows` → `"Stay away from windows" guidance`
- `keep_away_from_coast` → `"Keep away from coast" guidance`
- `follow_evacuation` → `Evacuation order guidance`
- `evacuate_now` → `"Evacuate now" instruction`
- `evacuate_area` → `"Evacuate area" instruction`
- `emergency_services` → `Emergency services contact guidance`
- `warning_label` → `Warning label`
- `expiry_time` → `Expiration time`

### Seeded corruption types (`CorruptionType`)
- `remove_negation` → `Removed "do not"`
- `reverse_direction` → `Reversed direction`
- `change_location` → `Changed place name`
- `change_time` → `Changed time`
- `change_number` → `Changed number`
- `remove_action` → `Removed protective action`
- `change_hazard` → `Swapped hazard name`
- `wrong_hazard_transplant` → `Replaced with wrong alert type`
- `clean_false_alarm` → `Clean text wrongly flagged`

### Channel formats (`Format`)
- `wea360` → `Phone alert (360 characters)`
- `wea90` → `Legacy phone alert (90 characters)`
- `sms` → `Text message (2 SMS segments)`
- `radio` → `Radio script (about 30 seconds)`
- `flyer` → `Printable flyer (600 characters)`

### Support levels & answer keys
- `tested` → `Tested against official templates`
- `partly_tested` → `Partly tested (unreviewed baseline)`
- `untested` → `Word lists ready (not yet benchmarked)`
- `fcc_human` → `Official FCC human templates`
- `human_reviewed` → `Reviewed by a native reader`
- `model_passed_unreviewed` → `Automated-pass drafts (not human reviewed)`

### Data precision & source origin
- `direct` → `Direct Census estimate`
- `puma_share_split` → `Split by neighborhood area shares`
- `county_fallback` → `County-level estimate (lower precision)`
- `cmam_long` → `Phone alert text (360-character field)`
- `cmam_short` → `Legacy phone alert text (90-character field)`
- `headline+instruction` → `Headline and safety instructions`
- `headline+description` → `Headline and alert summary`

### Alert types (`alertTypeKey`)
- `flash_flood_warning` → `Flash Flood Warning`
- `flash_flood_emergency` → `Flash Flood Emergency`
- `tornado_warning` → `Tornado Warning`
- `tornado_emergency` → `Tornado Emergency`
- `severe_thunderstorm` → `Severe Thunderstorm Warning`
- `snow_squall` → `Snow Squall Warning`
- `dust_storm` → `Dust Storm Warning`
- `hurricane` → `Hurricane Warning`
- `storm_surge` → `Storm Surge Warning`
- `extreme_wind` → `Extreme Wind Warning`
- `test_alert` → `National Test Alert`
- `tsunami_warning` → `Tsunami Warning`
- `earthquake_warning` → `Earthquake Warning`
- `boil_water_advisory` → `Boil Water Advisory`
- `911_outage_alert` → `9-1-1 Outage Alert`
- `avalanche_warning` → `Avalanche Warning`
- `fire_warning` → `Fire Warning`
- `hazardous_materials_warning` → `Hazardous Materials Warning`

---

## 5. Empty, Loading, and Error States (all 9 screens)

| Screen | Loading state | Empty state | Error state |
| --- | --- | --- | --- |
| **Overview** | `Loading replay summary and verification status…` | `No active demo snapshot loaded yet. Open live US alerts to inspect current warnings.` | `Could not load overview data. Reload the page or open the Hurricane Ida replay directly.` |
| **Intelligence Map** | `Loading active warnings and Census areas…` | `No active National Weather Service warnings match your filters right now. Open the Hurricane Ida replay to explore a full example.` | `Live National Weather Service alerts could not be reached. Switch to the Hurricane Ida replay or try again.` |
| **Incident Command** | `Loading alert details, map area, and population estimates…` | `No session activity recorded for this alert yet. Impact estimates, draft checks, edits, and exports appear here as you work.` | `This alert could not be loaded. Return to the alerts list or try again.` |
| **Translation & Verification** | `Running deterministic rules and independent back-translation…` | `Generate a draft or paste text to run the verification gate. Export stays locked until automated checks pass.` | `Verification could not finish. Deterministic rule results are shown below; retry to run the independent model check.` |
| **Design Studio (Flyer)** | `Checking flyer approval and building printable layout…` | `Open this view from a passing flyer draft in Translation & Verification to unlock printing.` | `This flyer could not be verified by the server, so printing stays disabled. Return to Translation & Verification and check again.` |
| **Preparedness** | `Estimating language-access needs for this area…` | `Draw an area on the map or pick a sample zone to preview language-access gaps before a storm.` | `Could not estimate population for this area. Choose a New York tract area or US county and try again.` |
| **Analytics & Testing** | `Loading test-lab results and language coverage…` | `We will publish every miss; test run pending. Coverage across official federal templates is shown below.` | `Could not load test-lab metrics. Reload the page to check again.` |
| **Organization (Memory, Review, Reports)** | `Loading local browser records…` | `Nothing saved in this browser yet. Export a checked draft in Translation & Verification to start a review package or report.` | `This file could not be read. Upload an unmodified Last Mile JSON verification record or review package.` |
| **Settings** | `Checking live service and model status…` | `No API keys are active on this server. Demo mode and deterministic rule checks still run normally.` | `Could not read server status. Check your connection and try again.` |

---

## 6. Badge Legend

- **`DEMO DATA`** — Real historical data from the September 1, 2021 Hurricane Ida New York City Flash Flood Emergency replay, not a live active warning.
- **`LIVE`** — Active warning fetched directly from the National Weather Service.
- **`STALE DATA`** — Live feed has not refreshed in over 10 minutes; verify directly with the National Weather Service before sharing.
- **`SIMULATED`** — Practice estimate or simulated alert cancellation created for training or demonstration. Never exportable as a live alert.
- **`Passed automated checks`** — Every deterministic rule and independent back-translation check passed on this exact unedited text. Still requires a human reviewer; not a guarantee of safety.
- **`Failed: export blocked`** — One or more required checks failed. Export stays locked until the problem is fixed and re-checked.
- **`Needs human review`** — Automated checks could not finish (for example, a checking model was unavailable) or the alert needs human judgment before sharing.
- **`Planned`** — A capability (or server/multi-user part of a capability) not yet built. Never a fake button.
