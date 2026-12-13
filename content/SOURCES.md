# Primary Sources & Access Log (`content/SOURCES.md`)

All sources verified and accessed on **2026-12-13** unless noted otherwise.

## Policy, Legal, and Emergency Alerting

- **NY Attorney General (March 2022):** "Attorney General James Calls on National Weather Service to Increase Language Accessibility of Emergency Alerts" — source for 18 deaths in New York State during Hurricane Ida and English/Spanish-only alerts.
  - https://ag.ny.gov/press-release/2022/attorney-general-james-calls-national-weather-service-increase-language (accessed 2026-12-13)
- **NY Attorney General (2025):** "Attorney General James Demands FCC Expand Multilingual Emergency Alerts" — source for 13 lives lost in New York City (kept distinct from NY State's 18) and the nearly 10-month FCC publication delay after January 2025 adoption.
  - https://ag.ny.gov/press-release/2025/attorney-general-james-demands-fcc-expand-multilingual-emergency-alerts (accessed 2026-12-13)
- **U.S. Government Accountability Office — GAO-26-107680 (January 26, 2026):** *Weather Safety: Agencies Face Challenges Related to Multilingual Weather Alerts, and AI Project Needs Better Planning* — NWS cell phone WEAs in English and Spanish (without AI translation); TV/radio EAS predominantly English-only; state/local WEAs (2019–2024) predominantly English-only.
  - https://www.gao.gov/products/GAO-26-107680 (accessed 2026-12-13)
- **47 CFR § 10.430 (eCFR):** Wireless Emergency Alerts character length rules — 360-character standard maximum; 90-character fallback for legacy network elements.
  - https://www.ecfr.gov/current/title-47/part-10/subpart-D (accessed 2026-12-13)
- **FCC 26-38 (June 2026):** Further Notice of Proposed Rulemaking proposing retirement of 90-character WEA versions.
  - https://docs.fcc.gov/public/attachments/FCC-26-38A1.pdf (accessed 2026-12-13)
- **FCC DA 26-812:** Public Notice setting comment dates (closed Sept 29, 2026) for FCC 26-38.
  - https://docs.fcc.gov/public/attachments/DA-26-812A1.pdf (accessed 2026-12-13)
- **FCC Multilingual WEA Program Page:** 18 alert types, 13 written languages + English + ASL video, optional for alerting authorities.
  - https://www.fcc.gov/multilingual-wireless-emergency-alerts (accessed 2026-12-13)
- **FCC Fillable Alert Templates (DOCX):** Official human translations across 18 alert types × 15 language variants (270 templates, scraped verbatim into `data/fcc/templates.json`).
  - https://www.fcc.gov/sites/default/files/FillableAlertTemplates-WEA-MultilingualOrder.docx (accessed 2026-12-13)
- **FCC DA 25-1078:** Establishes **June 12, 2028** carrier compliance deadline for multilingual WEA templates.
  - https://docs.fcc.gov/public/attachments/DA-25-1078A1.txt (accessed 2026-12-13)
- **Federal Register 2024-07401:** 2022 WEA totals (8,316 total WEAs: 2,325 Tornado Warnings, 2,184 Flash Flood Warnings).
  - https://www.govinfo.gov/content/pkg/FR-2024-05-13/html/2024-07401.htm (accessed 2026-12-13)

## Historical Disasters & Prior Art Research

- **NOAA / National Weather Service Service Assessment (March 2014):** *May 2013 Oklahoma Tornadoes and Flash Flooding*, Section 4.5 ("Crisis Communication: Non-English Speaking Public").
  - https://www.weather.gov/media/publications/assessments/13oklahoma_tornadoes.pdf (accessed 2026-12-13)
- **Uekusa, S. (2019):** "Disaster linguicism: Linguistic minorities in disasters," *Language in Society*, 48(3), 353–375 (citing Aguirre, B. E., 1988, "The lack of warnings before the Saragosa tornado," *IJMED*, 6(1), 65–74; 1987 Saragosa, TX F4 tornado, 30 deaths).
  - https://www.cambridge.org/core/journals/language-in-society/article/disaster-linguicism-linguistic-minorities-in-disasters/64F90D7B92E953BC719B0080986DD821 (accessed 2026-12-13)
- **University of Illinois / NOAA (NWS + LILT AI Translation):** Coverage of NWS AI translation across 30+ offices.
  - https://news.illinois.edu/researchers-advance-first-of-its-kind-ai-tool-for-translating-life-saving-weather-warnings-across-the-us/ (accessed 2026-12-13)
- **"From Binary to Bilingual" (arXiv:2510.14369):** Academic study of the NWS AI translation program.
  - https://www.arxiv.org/abs/2510.14369 (accessed 2026-12-13)
- **NBC News (April 2025):** Coverage of NWS automated translation pause during the LILT contract lapse.
  - https://www.nbcnews.com/news/us-news/national-weather-service-no-longer-translating-products-non-english-rcna200126 (accessed 2026-12-13)
- **ACL 2026 LT4CPR Workshop Paper:** Survey of U.S. emergency managers showing limited visibility into automated translation quality.
  - https://aclanthology.org/2026.lt4cpr-1.6.pdf (accessed 2026-12-13)
- **Futuri BEACON (EMS1):** Commercial AI translation and geo-targeting product overview.
  - https://www.ems1.com/emergency-management/beacon-redefining-emergency-alerts-for-a-digital-world (accessed 2026-12-13)
- **Vermont Emergency Management LASEC Working Group Notes:** Observations on Google Translate accuracy disparities across language families.
  - https://vem.vermont.gov/sites/demhs/files/documents/VT%20LASEC%20Working%20Group%20Meeting%20August%2023.pdf (accessed 2026-12-13)
- **Guidehouse (2024):** "Harnessing AI with Emergency Alerts and Warnings."
  - https://guidehouse.com/insights/defense-and-security/2024/harnessing-ai-with-emergency-alerts-and-warnings (accessed 2026-12-13)

## Public Datasets, APIs, and Map Tiles

- **National Weather Service Web API:** Active alerts and affected zone geometries (`https://api.weather.gov/alerts/active`).
  - https://www.weather.gov/documentation/services-web-api (accessed 2026-12-13)
- **Iowa Environmental Mesonet (IEM) Archive:** Hurricane Ida Sept 1, 2021 WFO OKX Flash Flood Emergency polygon and raw product text (`202109020128-KOKX-WGUS51-FFWOKX`).
  - https://mesonet.agron.iastate.edu/api/ (accessed 2026-12-13)
  - https://mesonet.agron.iastate.edu/api/1/nwstext/202109020128-KOKX-WGUS51-FFWOKX (accessed 2026-12-13)
- **U.S. Census Bureau ACS 2020–2024 5-Year & 2024 1-Year Summary Files (`B16001`, `C16001`):**
  - https://www2.census.gov/programs-surveys/acs/summary_file/2024/table-based-SF/data/5YRData/acsdt5y2024-b16001.dat (accessed 2026-12-13)
  - https://www2.census.gov/programs-surveys/acs/summary_file/2024/table-based-SF/data/5YRData/acsdt5y2024-c16001.dat (accessed 2026-12-13)
  - https://www2.census.gov/programs-surveys/acs/summary_file/2024/table-based-SF/data/1YRData/acsdt1y2024-c16001.dat (accessed 2026-12-13)
  - https://www2.census.gov/geo/docs/maps-data/data/rel2020/2020_Census_Tract_to_2020_PUMA.txt (accessed 2026-12-13)
  - https://www2.census.gov/geo/tiger/GENZ2024/shp/cb_2024_36_tract_500k.zip (accessed 2026-12-13)
- **OpenFreeMap & OpenStreetMap Tile Usage Policy:**
  - https://openfreemap.org (accessed 2026-12-13)
  - https://operations.osmfoundation.org/policies/tiles/ (accessed 2026-12-13)

## Linguistic & Terminology Sources (R-003, R-004, R-005)

- **Unicode CLDR (Common Locale Data Repository):** Bengali (`bn.xml`), Vietnamese (`vi.xml`), and numbering systems (`numberingSystems.xml`, `beng` digits `০১২৩৪৫৬৭৮৯`).
  - https://raw.githubusercontent.com/unicode-org/cldr/main/common/main/bn.xml (accessed 2026-12-13)
  - https://raw.githubusercontent.com/unicode-org/cldr/main/common/main/vi.xml (accessed 2026-12-13)
  - https://raw.githubusercontent.com/unicode-org/cldr/main/common/supplemental/numberingSystems.xml (accessed 2026-12-13)
- **Ready.gov Vietnamese Flood Safety Guide:** Official Vietnamese flood prohibition and "Turn Around, Don't Drown" phrasing (`Không đi bộ, bơi lội, hoặc lái xe qua dòng nước lũ`, `Quay lại, Đừng chết đuối!`).
  - https://www.ready.gov/vi/floods (accessed 2026-12-13)
- **Bengali & English Wiktionary (specific headword pages, all verified HTTP 200 on 2026-12-13):**
  - Negation & verbs: `https://en.wiktionary.org/wiki/%E0%A6%A8%E0%A6%BE` (`না`), `https://en.wiktionary.org/wiki/%E0%A6%A8%E0%A6%AF%E0%A6%BC` (`নয়`), `https://en.wiktionary.org/wiki/%E0%A6%A8%E0%A7%87%E0%A6%87` (`নেই`), `https://bn.wiktionary.org/wiki/%E0%A6%AC%E0%A6%BF%E0%A6%B0%E0%A6%A4` (`বিরত`), `https://bn.wiktionary.org/wiki/%E0%A6%8F%E0%A6%A1%E0%A6%BC%E0%A6%BE%E0%A6%A8%E0%A7%8B` (`এড়ানো`/`এড়িয়ে`), `https://en.wiktionary.org/wiki/%C4%91%E1%BB%ABng` (`đừng`), `https://en.wiktionary.org/wiki/ch%E1%BB%9B` (`chớ`).
  - Directions & core emergency terms: `https://bn.wiktionary.org/wiki/%E0%A6%89%E0%A6%81%E0%A6%9A%E0%A7%81` (`উঁচু`/`উচ্চ`), `https://en.wiktionary.org/wiki/%E0%A6%89%E0%A6%A4%E0%A7%8D%E0%A6%A4%E0%A6%B0` (`উত্তর`/`দক্ষিণ`), `https://en.wiktionary.org/wiki/%E0%A6%AA%E0%A7%82%E0%A6%B0%E0%A7%8D%E0%A6%AC` (`পূর্ব`/`পশ্চিম`), `https://en.wiktionary.org/wiki/%E0%A6%AD%E0%A6%BF%E0%A6%A4%E0%A6%B0%E0%A7%87` (`ভিতরে`/`ভেতরে`/`বাইরে`), `https://en.wiktionary.org/wiki/%E0%A6%89%E0%A6%AA%E0%A6%B0%E0%A7%87` (`উপরে`/`নিচে`), `https://en.wiktionary.org/wiki/%E0%A6%A6%E0%A6%BF%E0%A6%95%E0%A7%87` (`দিকে`), `https://en.wiktionary.org/wiki/%E0%A6%AC%E0%A6%A8%E0%A7%8D%E0%A6%AF%E0%A6%BE` (`বন্যা`), `https://en.wiktionary.org/wiki/%E0%A6%86%E0%A6%B6%E0%A7%8D%E0%A6%B0%E0%A6%AF%E0%A6%BC` (`আশ্রয়`), `https://en.wiktionary.org/wiki/%E0%A6%AA%E0%A6%B0%E0%A7%8D%E0%A6%AF%E0%A6%A8%E0%A7%8D%E0%A6%A4` (`পর্যন্ত`), `https://en.wiktionary.org/wiki/%E0%A6%AE%E0%A7%87%E0%A6%AF%E0%A6%BC%E0%A6%BE%E0%A6%A6` (`মেয়াদ`), `https://bn.wiktionary.org/wiki/%E0%A6%B8%E0%A6%A4%E0%A6%B0%E0%A7%8D%E0%A6%95%E0%A6%A4%E0%A6%BE` (`সতর্কতা`), `https://en.wiktionary.org/wiki/%E0%A6%9C%E0%A6%B0%E0%A7%81%E0%A6%B0%E0%A6%BF` (`জরুরি`).
- **Wikipedia (specific articles, verified HTTP 200 on 2026-12-13):**
  - Bengali grammar negation (`না`, `নি`, `নয়`, `নেই`): `https://en.wikipedia.org/wiki/Bengali_grammar#Negation`
  - Bengali hazard terms: `https://bn.wikipedia.org/wiki/%E0%A6%AC%E0%A6%A8%E0%A7%8D%E0%A6%AF%E0%A6%BE` (`আকস্মিক বন্যা`, `বন্যা`), `https://bn.wikipedia.org/wiki/%E0%A6%9F%E0%A6%B0%E0%A7%8D%E0%A6%A8%E0%A7%87%E0%A6%A1%E0%A7%8B` (`টর্নেডো`), `https://bn.wikipedia.org/wiki/%E0%A6%98%E0%A7%82%E0%A6%B0%E0%A7%8D%E0%A6%A3%E0%A6%BF%E0%A6%9D%E0%A6%A1%E0%A6%BC` (`হারিকেন`, `ঘূর্ণিঝড়`), `https://bn.wikipedia.org/wiki/%E0%A6%9C%E0%A6%B2%E0%A7%8B%E0%A6%9A%E0%A7%8D%E0%A6%9B%E0%A7%8D%E0%A6%AC%E0%A6%BE%E0%A6%B8` (`জলোচ্ছ্বাস`), `https://bn.wikipedia.org/wiki/%E0%A6%AC%E0%A6%9C%E0%A7%8D%E0%A6%B0%E0%A6%9D%E0%A6%A1%E0%A6%BC` (`বজ্রঝড়`).

## Added languages (2026-12-13, Research on Claude Code)

- **German, Italian, Portuguese, Tagalog, Hindi (fully sourced):** every "do not" word and glossary term is quoted from the official FCC Multilingual WEA Templates in `data/fcc/templates.json` (FCC FillableAlertTemplates-WEA-MultilingualOrder.docx). A script checked that each word appears in the template(s) named in its `source`, and the official clean translations were run through the rule checks: the only remaining flags come from the templates themselves (German Hazardous Materials omits time and place; km/h instead of mph; the Italian Avalanche template drops "after evacuation"). Hindi native digits: Unicode CLDR `numberingSystems.xml` (`deva`). Direction pairs and AM/PM words are not yet sourced for these five.
- **45 partial languages (untested):** pl, ur, pa, el, he, fa, hbs, gu, ta, hy, te, nv, hmn (individual languages in Census ACS B16001) and yi, uk, yo, tw, ig, ne, mr, ml, kn, am, so, sw, sm, haw, ilo, tr, nl, ro, hu, cs, sq, bg, lt, ps, ti, ha, wo, si, ka, uz, id, ceb. Only name, native name, writing system and native digits (Unicode code points for the decimal digit blocks), following Unicode CLDR names, not yet re-checked by a person. They have no "do not" words, direction pairs or glossary, so those rule checks are skipped and the support badge shows "Untested". Languages written without spaces (Chinese, Japanese, Thai, Lao, Khmer, Burmese) stay out until the gate can split their words.
