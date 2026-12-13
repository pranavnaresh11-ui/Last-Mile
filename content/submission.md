# Blind Spot Hackathon Submission Package (`content/submission.md`)

Tasks: **R-008** (2-minute video script draft) and **R-009** (final submission text).
> **Before submitting (by 12:30 PM ET Sunday, Dec 13, 2026):** Replace every `[BRACKETED]` placeholder below with the exact measured numbers from `data/metrics/verification-metrics.json` (B-009) and the live Production URL, and check which language/format currently passes in the live Studio before recording (never hard-code which language passes). Never round up or invent numbers.


**Links for the form:** Live demo https://lastmile-alerts.vercel.app (no login; opens on the labeled DEMO DATA Hurricane Ida replay) · Code https://github.com/svarpatel-dev/Last-Mile

---

## 1. Connection to "After the headlines" (2 sentences max)

After Hurricane Ida in 2021, New York's flash flood alerts went out only in English and Spanish, and the NY Attorney General reported that most of the 18 people who died in New York had limited English or Spanish; the story faded, and phone alerts are still issued only in English and Spanish, with the FCC's 13-language templates not required until June 2028. Last Mile checks that a translated alert keeps its life-saving instruction — including every "do not" — inside phone-alert character limits for the languages people in the warning area actually speak, and publishes how often its own checks miss.

---

## 2. Project Description (must stay under 2,000 characters)

During Hurricane Ida in 2021, New York's flood alerts went out only in English and Spanish; the NY Attorney General reported most of the 18 people who died in New York had limited English or Spanish. Phone alerts are still issued in English and Spanish, and FCC pre-translated templates (18 alert types, 13 languages) are not required on carriers until June 12, 2028 — leaving out languages like Bengali. The weather service's AI translation covers websites and radio, and commercial suites translate without a published miss rate; we found no free tool that checks whether a translated alert kept its meaning inside phone-alert character limits. A dropped "do not" can tell someone to drive into a flood.

Last Mile is that check. It loads a live National Weather Service alert (or our Hurricane Ida replay), overlays Census ACS 2020–2024 data to estimate who may not understand the alert (for Ida: about 929,533 residents who speak English less than "very well", 36.7% in languages with no FCC template), and drafts within the 360-character phone limit (plus 90-char, SMS, radio, flyer). Every draft must pass a two-layer gate before export: deterministic rule checks with no AI (length, script, numbers, times, places, negations, directions, required phrases, glossary) then independent back-translation by a different model family (Gemini writes; Claude Sonnet 5.5 checks, never seeing the original). Any edit clears verification; the server refuses export if the alert was updated, cancelled or expired. Last Mile prepares checked drafts for a human originator and never sends alerts.

Tested on seeded errors against official FCC human Vietnamese templates, the gate caught 79 of 80 (93.3%–99.8% 95% CI), missed 1, and wrongly flagged 12 of 18 clean texts (mostly official templates over the 360-character limit); on Bengali (unreviewed AI drafts as answer key) it caught 37 of 37 and flagged 0 of 9 clean texts. Population figures are estimates with margins of error.

*(Character count verified under the 2,000-character limit.)*

---

## 3. AI Tools Declaration (`TEAM.md` O-6)

- **Coding and research agents:** Claude Code (Claude Opus 5.5, plus Claude Fable 5.2 for end-to-end bug-fix and judge-style testing passes) built Lanes A and B, including the UI. Our fourth team member (apalwai) used OpenAI Codex for some UI work. Antigravity was used for research, fact-checking, content, and the initial repository scaffold (`A-000`, `A-001`, `A-004`, `A-005`).
- **Models called by the deployed application:** Google Gemini (`gemini-3.5-flash-lite`) writes draft translations; Anthropic's Claude Sonnet 5.5 (`claude:claude-sonnet-5-5`) checks them on the deployed site, the same checker that produced our test-lab numbers. The code also supports OpenAI's open-weight `gpt-oss-120b` on Groq as the checker, with Claude as the quota fallback; writer and checker are never the same model. Two clearly labeled advisory panels also call models on the deployed site: a second reading by `gpt-oss-120b` on Groq, and a source check by the configured checker (Claude Sonnet 5.5); neither affects the verdict. The model that actually answered is shown in the UI, export record, Honesty Center, and `/api/health`.

---

## 4. Two-Minute Demo Video Script (R-008 — Hard Stop at 2:00, Target 1:50)

> **Recording note (`R-B-11`):** Never hard-code which language passes — check the live Studio right before recording. In the served demo run (run 2, Claude Sonnet 5.5 checker), **Bengali passes at 360 characters, radio and flyer, and is blocked at 90 characters and SMS**; **Vietnamese passes at 360, radio and flyer**. An earlier run blocked Bengali in every format (kept public in `data/demo/compose/superseded/`). Honest line: "The same pipeline wrote different drafts on two runs; the gate blocked the ones that dropped 'turn around'." Show a real block first, then a passing draft through Export.

| Time | Screen | Narration |
| --- | --- | --- |
| 0:00–0:18 | Overview, then click **Open the Hurricane Ida replay** | "September 1, 2021. Hurricane Ida floods New York. Phone warnings went out only in English and Spanish. The New York Attorney General later reported that most of the 18 people who died in New York had limited English or Spanish. The headline faded, but phone alerts still work the same way." |
| 0:18–0:33 | Ida Alert Page: map + Impact Panel | "Last Mile loads that real warning polygon and overlays Census data: an estimated 929,533 residents inside have potential language-access needs outside English and Spanish — and 36.7% speak a language with no FCC template even after 2028, led by roughly 73,100 Bengali speakers." |
| 0:33–0:44 | Honesty Center: Prior Art table (briefly) | "Translators already exist — NWS uses AI translation on websites, and FCC templates arrive in 2028 for 13 languages. What we couldn't find is a free tool that checks whether the life-saving instruction actually survived." |
| 0:44–1:16 | Studio: open a blocked draft (currently Bengali SMS), then a passing draft (currently Bengali 360) → Verification Center → Naive vs. Verified → 90-char cutoff | "Here in Studio, deterministic rule checks run first with no AI — length, numbers, times, places, sourced negation words, and direction opposites — then an independent verifier from a different model family that never saw the original translates it back. On the short Bengali text message, the gate blocks export because the AI draft dropped 'turn around' and 'do not drive into flood water' — we don't hide failed drafts; the same pipeline gave different drafts on two runs, and the gate blocked the ones that dropped 'turn around'. On the Bengali phone alert, every check passes; click Naive vs. Verified to remove 'do not' and watch it block immediately with the exact reason. Toggle to the legacy 90-character limit and you see the exact cutoff." |
| 1:16–1:29 | Export Panel (on the passing draft) + Simulate NWS Cancellation | "Only an unedited passing draft opens Review and Export for a human originator. If the weather service cancels or updates the alert, the server refuses the export." |
| 1:29–1:44 | Honesty Center: Harness metrics, ablation, misses | "On official FCC human Vietnamese translations, our gate caught 79 of 80 planted errors, missed 1, and flagged 12 of 18 clean texts — alongside a rules-only baseline and every miss listed openly." |
| 1:44–1:54 | Limitations card | "Last Mile never sends alerts, doesn't replace human translators, and measures seeded errors rather than real-world translator mistakes." |
| 1:54–2:00 | Title / Closing line | "Every character in an emergency alert has to count. Last Mile checks they still say 'do not.'" |

---

## 5. Sources Summary (paste into Submission Form Sources field)

See `content/SOURCES.md` for full URLs and access dates (all accessed 2026-12-13):
- NY Attorney General press releases (March 2022 & 2025)
- GAO-26-107680 (Jan 2026)
- 47 CFR § 10.430, FCC 26-38, FCC DA 26-812, FCC DA 25-1078, FCC FillableAlertTemplates-WEA-MultilingualOrder.docx, Federal Register 2024-07401
- NOAA/NWS May 2013 Oklahoma Tornadoes and Flash Flooding Service Assessment (§4.5) & Uekusa (2019) *Language in Society* (citing Aguirre 1988, Saragosa 1987)
- U.S. Census Bureau ACS 2020–2024 5-Year (`B16001`, `C16001`, `B16002`) & TIGER/Line 2024 tract/county shapefiles
- Iowa Environmental Mesonet (IEM) Hurricane Ida NYC replay (`202109020128-KOKX-WGUS51-FFWOKX`) & NWS API (`api.weather.gov`)
- ACL 2026 LT4CPR emergency manager survey, University of Illinois / arXiv:2510.14369, NBC News (April 2025), Guidehouse (2024), Vermont LASEC notes
- Unicode CLDR (`ar.xml`, `bn.xml`, `es.xml`, `fr.xml`, `ko.xml`, `ru.xml`, `vi.xml`, `numberingSystems.xml`), FCC Multilingual WEA Templates (used verbatim across `ar`, `es`, `fr`, `ht`, `ko`, `ru`, `vi`), Ready.gov Vietnamese Flood Safety Guide, English & Bengali Wiktionary, Bengali & English Wikipedia
