# Blind Spot Hackathon Submission Package (`content/submission.md`)

Tasks: **R-008** (2-minute video script draft) and **R-009** (final submission text).
> **Before submitting (by 12:30 PM ET Sunday, Dec 13, 2026):** Replace every `[BRACKETED]` placeholder below with the exact measured numbers from `data/metrics/verification-metrics.json` (B-009) and the live Vercel URL, and confirm the generator/verifier model IDs match `/api/health` (if `C-B-11` changes the verifier before freeze, update the verifier ID here too). Never round up or invent numbers.

---

## 1. Connection to "After the headlines" (2 sentences max)

After Hurricane Ida in 2021, New York's flash flood alerts went out only in English and Spanish, and the NY Attorney General reported that most of the 18 people who died in New York had limited English or Spanish; the story faded, and phone alerts are still issued only in English and Spanish, with the FCC's 13-language templates not required until June 2028. Last Mile checks that a translated alert keeps its life-saving instruction — including every "do not" — inside phone-alert character limits for the languages people in the warning area actually speak, and publishes how often its own checks miss.

---

## 2. Project Description (must stay under 2,000 characters)

During Hurricane Ida in 2021, New York's flood alerts went out only in English and Spanish; the NY Attorney General reported most of the 18 people who died in New York had limited English or Spanish. Phone alerts are still issued in English and Spanish, and FCC pre-translated templates (18 alert types, 13 languages) are not required on carriers until June 12, 2028 — leaving out languages like Bengali. Weather machine translation exists, but we found no free tool that checks whether a translated alert kept its meaning inside phone-alert character limits. A dropped "do not" can tell someone to drive into a flood.

Last Mile is that check. It loads a live National Weather Service alert (or our Sept 1, 2021 Hurricane Ida NYC replay), overlays Census ACS 2020–2024 data to estimate residents with potential language-access needs (speak English less than "very well") and which languages lack an FCC template, and drafts within the 360-character phone limit (plus 90-character legacy test, SMS, radio, and flyer). Every draft must pass a two-layer gate before export: deterministic rule checks with no AI (grapheme length, encoding, script, numbers, times, places, sourced negation words, direction opposites, must-preserve items, glossary) followed by independent back-translation from a different model family (Gemini writes; Anthropic's Claude — or OpenAI's open-weight gpt-oss-120b on Groq — checks without seeing the original). Any edit clears verification, and server-side UpdateLock blocks export if NWS updated, cancelled, or expired the alert. Last Mile prepares checked drafts for a human originator and never sends alerts.

Tested on seeded errors against official FCC human Vietnamese templates, the gate caught [k] of [n] ([low]%–[high]% 95% CI), missed [m], and wrongly flagged [f] of [c] clean texts; Bengali uses unreviewed machine drafts. Population figures are estimates with margins of error.

*(Character count verified under the 2,000-character limit.)*

---

## 3. AI Tools Declaration (`TEAM.md` O-6)

- **Coding and research agents:** Claude Code with Claude Opus 5.5 built Lanes A and B. Antigravity was used for research, fact-checking, and the initial repository scaffold (`A-000`, `A-001`, `A-004`, `A-005`).
- **Models called by the deployed application:** Google Gemini (`gemini-3.5-flash-lite`) writes draft translations; a different model family — Anthropic's Claude (`claude:claude-opus-5-5`, overridable via `LLM_VERIFIER_MODEL`) when `ANTHROPIC_API_KEY` is configured, or OpenAI's open-weight `gpt-oss-120b` run on Groq (`groq:openai/gpt-oss-120b`) when Claude is not configured (falling back to `gemini-3.8-flash` if both are unset) — performs independent fact extraction, back-translation, and comparison without seeing the original English alert. Active model IDs are reported live on the Honesty Center and `/api/health`.

---

## 4. Two-Minute Demo Video Script (R-008 — Hard Stop at 2:00, Target 1:50)

| Time | Screen | Narration |
| --- | --- | --- |
| 0:00–0:18 | Overview, then click **Open the Hurricane Ida replay** | "September 1, 2021. Hurricane Ida floods New York. Phone warnings went out only in English and Spanish. The New York Attorney General later reported that most of the 18 people who died in New York had limited English or Spanish. The headline faded, but phone alerts still work the same way." |
| 0:18–0:33 | Ida Alert Page: map + Impact Panel | "Last Mile loads that real warning polygon and overlays Census data: an estimated 929,533 residents inside have potential language-access needs outside English and Spanish — and 36.7% speak a language with no FCC template even after 2028, led by roughly 73,100 Bengali speakers." |
| 0:33–0:46 | Honesty Center: Prior Art table (briefly) | "Translators already exist — NWS uses AI translation on websites, and FCC templates arrive in 2028 for 13 languages. What we couldn't find is a free tool that checks whether the life-saving instruction actually survived." |
| 0:46–1:16 | Studio: Bengali 360 → Verification Center → Naive vs. Verified → 90-char cutoff | "Here is the alert in Bengali inside the 360-character phone limit. Deterministic rule checks run first with no AI — length, numbers, times, places, sourced negation words, and direction opposites — then a separate verifier from a different model family that never saw the original translates it back (Gemini writes; Anthropic's Claude — or OpenAI's open-weight gpt-oss-120b on Groq — checks). Now a seeded test removes 'do not': immediately blocked with the exact reason. Toggle to the legacy 90-character limit and you see the exact cutoff." |
| 1:16–1:29 | Export Panel + Simulate NWS Cancellation | "A human reviews and approves before exporting an unofficial relay pack. If the weather service cancels the alert, UpdateLock blocks export on the server." |
| 1:29–1:44 | Honesty Center: Harness metrics, ablation, misses | "On official FCC human Vietnamese translations, our gate caught [k] of [n] seeded errors, missed [m], and flagged [f] clean texts — alongside a rules-only baseline and every miss listed openly." |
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
- Unicode CLDR (`bn.xml`, `vi.xml`, `numberingSystems.xml`), Ready.gov Vietnamese Flood Safety Guide, English & Bengali Wiktionary, Bengali & English Wikipedia
