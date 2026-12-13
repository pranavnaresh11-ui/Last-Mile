# Fact-Check Log & Demo Language Decision (`content/facts.md`)

Tasks: **R-001** (fact-check of `docs/BUILD_SPEC.md` §3.2) and **R-002** (demo language confirmation).
Verified on **2026-12-13** against primary government, academic, and dataset sources.

---

## R-001: Verification of Section 3.2 Unverified Claims

### 1. U.S. Limited English Proficiency (LEP) Population & Per-Language Shares
- **Original unverified claim in §3.2:** "27.4 million Americans speak English less than 'very well,' and the per-language percentages (Vietnamese 55.6%, Khmer 50.6%, Korean 48.7%, Chinese 48.3%, Haitian Creole 44.3%)."
- **Verdict:** **DO NOT USE the old secondary-blog figures (27.4M / 55.6% / etc.).** Replace with exact primary U.S. Census Bureau figures pulled directly on 2026-12-13 from official ACS summary files:
  - **ACS 2020–2024 5-Year Detailed Table `B16001`** (U.S. total row `0100000US`, population age 5+):
    - Total population 5 years and over: **316,142,548**
    - Speak English only: **245,767,039**
    - Speak a language other than English and speak English **less than "very well"**: **27,139,643** (**8.58%**)
    - Per-language shares speaking English less than "very well" (among speakers of that language age 5+):
      - **Vietnamese:** 901,832 of 1,562,558 (**57.7%**)
      - **Khmer:** 105,362 of 197,452 (**53.4%**)
      - **Chinese (incl. Mandarin, Cantonese):** 1,815,921 of 3,549,780 (**51.2%**)
      - **Korean:** 555,923 of 1,101,846 (**50.5%**)
      - **Bengali:** 178,570 of 430,106 (**41.5%**)
      - **Spanish:** 17,218,782 of 42,869,908 (**40.2%**)
      - **Haitian:** 374,166 of 937,751 (**39.9%**)
    - Primary source: `https://www2.census.gov/programs-surveys/acs/summary_file/2024/table-based-SF/data/5YRData/acsdt5y2024-b16001.dat` (metadata: `https://api.census.gov/data/2024/acs/acs5/groups/B16001.json`)
  - **ACS 2024 1-Year Table `C16001`** (U.S. total row `0100000US`, population age 5+):
    - Total population 5 years and over: **321,745,943**
    - Speak English **less than "very well"**: **28,918,748** (**8.99%**)
    - Primary source: `https://www2.census.gov/programs-surveys/acs/summary_file/2024/table-based-SF/data/1YRData/acsdt1y2024-c16001.dat` (metadata: `https://api.census.gov/data/2024/acs/acs1/groups/C16001.json`)
- **Required wording reminder:** Always describe this population as *"estimated people with potential language-access needs (speak English less than 'very well')"* — Census measures **spoken** English ability, not reading ability.

### 2. 1987 Saragosa, Texas F4 Tornado
- **Original unverified claim in §3.2:** "1987 Saragosa, Texas ... deaths linked to missing Spanish warnings."
- **Verdict:** **CONFIRMED** with exact primary attribution.
  - On May 22, 1987, an F4 tornado struck the predominantly Mexican-descent, Spanish-speaking unincorporated community of Saragosa, Texas, killing **30 people** and injuring over 100.
  - Disaster sociologist Benigno E. Aguirre (1988) documented the warning breakdown — including the lack of timely translated Spanish warnings reaching residents watching Spanish-language television without local severe-weather crawls. Shinya Uekusa (2019) cites Aguirre's Saragosa study as a foundational example of "disaster linguicism."
  - Primary sources:
    - Aguirre, B. E. (1988). "The lack of warnings before the Saragosa tornado." *International Journal of Mass Emergencies and Disasters*, 6(1), 65–74.
    - Uekusa, S. (2019). "Disaster linguicism: Linguistic minorities in disasters." *Language in Society*, 48(3), 353–375: `https://www.cambridge.org/core/journals/language-in-society/article/disaster-linguicism-linguistic-minorities-in-disasters/64F90D7B92E953BC719B0080986DD821`

### 3. 2013 Oklahoma Flash Floods (May 31, 2013)
- **Original unverified claim in §3.2:** "2013 Oklahoma deaths linked to missing Spanish warnings."
- **Verdict:** **CONFIRMED (use exact NOAA/NWS wording; do not overstate causality).**
  - In the official **NOAA / National Weather Service Service Assessment: *May 2013 Oklahoma Tornadoes and Flash Flooding*** (March 2014), Section 4.5 ("Crisis Communication: Non-English Speaking Public") documents that among those killed in the May 31, 2013 tornado and flash flooding was a Spanish-speaking family of Guatemalan immigrants, notes that local NWS warning products (including NOAA Weather Radio) were primarily available only in English, and highlights systemic gaps and reliance on one-way translation by third-party Spanish-language media outlets.
  - Primary source: `https://www.weather.gov/media/publications/assessments/13oklahoma_tornadoes.pdf`
  - **Safe wording:** "In its May 2013 Oklahoma Tornadoes and Flash Flooding Service Assessment (Section 4.5), NOAA/NWS documented fatal impacts on Spanish-speaking Guatemalan residents and identified major gaps in non-English warning products."

### 4. GAO-26-107680 & Claim That NWS Skips AI for WEA "Because of Character Limits"
- **Original unverified claim in §3.2:** "Any claim that GAO says NWS skips AI translation for phone alerts 'because of character limits.'"
- **Verdict:** **DROPPED — DO NOT CLAIM THIS.**
  - **GAO-26-107680** (*Weather Safety: Agencies Face Challenges Related to Multilingual Weather Alerts, and AI Project Needs Better Planning*, Jan 26, 2026) confirms that:
    1. NWS provides cell phone WEAs in English and Spanish and **does not use AI translation** to generate Spanish WEAs.
    2. NWS uses AI translation (LILT) for other products (forecasts, watches, warnings on websites/radio across select offices).
    3. State and local alerting authorities issued the vast majority of their WEAs (2019–2024) in English only, and TV/radio EAS alerts remain predominantly English-only.
    4. NWS's AI translation project lacked a formal long-term strategic plan.
  - However, we did **not** confirm that GAO attributes NWS skipping AI translation for WEAs specifically to carrier character limits. Do not state that causal link.
  - Primary source: `https://www.gao.gov/products/GAO-26-107680`

### 5. Hurricane Ida Victims' Specific Languages Beyond AG Wording
- **Verdict:** **KEEP STRICTLY TO NY AG EXACT WORDING (DO NOT SPECULATE).**
  - State count (NY AG March 2022): *"The storm caused 18 deaths in New York, and the majority of those individuals were of Asian descent and did not speak or had limited proficiency in English or Spanish."* (`https://ag.ny.gov/press-release/2022/attorney-general-james-calls-national-weather-service-increase-language`)
  - City count (NY AG 2025): *"13 lives in New York City"* — never merge with the state count of 18. (`https://ag.ny.gov/press-release/2025/attorney-general-james-demands-fcc-expand-multilingual-emergency-alerts`)

### 6. Technical Data-Structure Checks (§3.2 Items Resolved by Data Builds)
- **ACS B16001 at Census tract level (checked in A-005 & A-006):** **NOT published at tract level.** In ACS 2020–2024 5-year, detailed table `B16001` is published at **PUMA level (`795P200US`) and above** (not tract or county level). Last Mile splits tract-level `C16001` broad language groups using exact 2020 Tract-to-PUMA `B16001` shares (`tableUsed: "C16001+B16001_puma_split"`, Contract v2), disclosed on screen as an approximation.
- **NWS API fields (checked in B-003 on 610 active + 500 history alerts, commit `ce5caa0`):** Confirmed `properties.messageType` (`"Alert"` / `"Update"` / `"Cancel"`), `properties.references` (array of objects `{ "@id", "identifier", "sender", "sent" }`), and `properties.replacedBy` (full alert URL string, absent when not replaced). `parameters.CMAMtext` and `CMAMlongtext` were **not observed** in active or history feeds, so live `composeSource` uses `headline+instruction` (or `headline+description` in Contract v3); 98% of active alerts had `geometry: null` and are rebuilt from `affectedZones`.
- **FCC Template Lengths & Missing Spanish Tornado Warning (checked in B-004 `data/fcc/summary.json`, commit `88af0d0`):**
  - 17 of 18 official FCC English templates exceed 90 graphemes (only `earthquake_warning` at 83 graphemes fits under 90); 6 of 18 exceed 360 graphemes before slot expansion (`tornado_emergency` 392, `dust_storm` 366, `boil_water_advisory` 561, `avalanche_warning` 392, `fire_warning` 467, `hazardous_materials_warning` 392).
  - **IMPORTANT — No Spanish Tornado Warning template in official FCC file:** Both the Spanish `"Tornado Warning"` and `"Tornado Emergency"` rows in `FillableAlertTemplates-WEA-MultilingualOrder.docx` contain Tornado Emergency text (`UNA EMERGENCIA POR TORNADO ... peligro de muerte`). The official FCC file has **no Spanish Tornado Warning text**, leaving 269 of 270 rows usable (`findTemplate(..., "tornado_warning", "es")` returns `null`). **Wording rule:** Do not let any copy, video script, or submission text claim a Spanish Tornado Warning FCC template exists.

---

## R-002: Demo Language Confirmation

- **Rule (`docs/BUILD_SPEC.md` §4.2):** Primary demo language must be **outside** the 13 FCC multilingual WEA template languages and have a large estimated limited-English population inside the Hurricane Ida NYC Flash Flood Emergency warning polygon (`demo-ida-nyc-2021`). Second language must be **Vietnamese (`vi`)** because it has an official FCC human answer key for the test lab.
- **Census Data inside the Ida NYC Polygon** (final values from `data/demo/impact.json`, confirmed by Lane A at `04:23 ET` after `A-014` county fallback & `A-015` `B16002` households; 2,385 intersected units, ACS 2020–2024 5-year `C16001+B16001_puma_split`):
  - Total limited-English (`lepAll`): **1,819,484 ± 17,865** (range 1,801,619 to 1,837,349)
  1. Spanish (`es`) — 889,951 ± 12,854 (currently carried by phone alerts)
  2. Chinese (`zh`) — 306,602 ± 6,824 (FCC template language)
  3. Russian (`ru`) — 101,375 ± 3,331 (FCC template language)
  4. **Bengali (`bn`) — 73,101 ± 2,802** (range 70,298 to 75,903; **NO FCC template — #1 non-FCC single language in the warning polygon**)
  5. Yiddish / West Germanic group — 56,245 ± 3,784 (no FCC template; multi-language Census group)
  6. Haitian Creole (`ht`) — 40,273 ± 2,260 (FCC template language)
  7. Korean (`ko`) — 31,777 ± 2,165 (FCC template language)
  8. Arabic (`ar`) — 30,144 ± 2,677 (FCC template language)
  9. West African group — 24,083 ± 1,976 (no FCC template; multi-language Census group)
  10. French (`fr`) — 23,410 ± 1,731 (FCC template language)
  - Non-Spanish LEP gap inside polygon (`lepOtherThanSpanish`): **929,533 ± 22,008** (range 907,524 to 951,541).
  - No-FCC-template LEP (`lepNoFccTemplate`): **341,820 ± 5,934** (range 335,887 to 347,754) — **36.7%** template-gap share (`341,820 / 929,533 = 36.77%`, rounded **down** to `36.7%`; never round up).
  - Limited-English households (`B16002`, total only — never per language): **473,330 ± 6,959** of **3,399,651 ± 11,675** total households.
- **Decision (confirmed 2026-12-13):**
  - **Primary demo language:** **Bengali (`bn`)** — #1 single language without an FCC template inside the Hurricane Ida NYC warning polygon (73,101 ± 2,802 estimated residents with potential language-access needs).
  - **Secondary / benchmark language:** **Vietnamese (`vi`)** — covered by all 18 official FCC human WEA templates (`data/fcc/templates.json`), enabling ground-truth testing in the seeded-corruption harness.
