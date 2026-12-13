# How Last Mile Works & What It Measures

## Overview

Last Mile prepares checked multilingual emergency alert drafts for a human alert originator. It never sends, issues, or transmits official alerts.

1. **Alert ingestion:** Loads active National Weather Service (NWS) alerts from `api.weather.gov` (rebuilding missing polygons from `affectedZones` so no alert is dropped), or loads the clearly labeled **DEMO DATA** Hurricane Ida replay (Sept 1, 2021 New York City Flash Flood Emergency from the Iowa Environmental Mesonet archive).
2. **Geospatial language-gap estimation (no AI):** Intersects the warning polygon against Census tract geometries (with nationwide county fallback outside tract-loaded states) joined to American Community Survey (ACS 2020–2024 5-year) language-by-English-ability data (`C16001` groups disaggregated with exact 2020 Tract-to-PUMA `B16001` shares, plus total limited-English households from `B16002`). Computes estimated people with potential language-access needs (speak English less than "very well") with 90% margins of error, separates Spanish (phone alerts are currently issued in English and Spanish), and computes the **template gap** — the share of non-Spanish language-access needs whose language has **no FCC multilingual template**, even after the June 12, 2028 compliance deadline.
3. **Character-constrained composition:** Phone alerts allow up to 360 characters; some older network parts only carry 90 (which the FCC proposed retiring in June 2026). We test both, plus SMS segment budgets, 30-second radio scripts, and printable flyer text, counting Unicode grapheme clusters (`Intl.Segmenter`) rather than UTF-16 string length. Meaning is prioritized in strict order: protective action > hazard > location > direction > negation > timing > context. A negation ("do not") is never dropped while its action is kept.
4. **Two-layer verification gate:**
   - **Deterministic rule checks (no AI):** character limit, encoding safety, Unicode script match, exact numbers and times (with native-digit normalization), verbatim Latin-script place names, sourced negation word lists, direction opposite-pair polarity guard, hazard terms, per-alert-type must-preserve checklists, and approved emergency glossary terms.
   - **Independent model checks (separate context, different model families):** Google Gemini (`gemini-3.5-flash-lite`) writes draft translations; Anthropic's Claude Sonnet 5.5 (`claude:claude-sonnet-5-5`) checks them on the deployed site, the same checker that produced our test-lab numbers. The code also supports OpenAI's open-weight `gpt-oss-120b` on Groq as the checker, with Claude as the quota fallback; writer and checker are never the same model (the UI, export record, and `/api/health` show which model actually answered). The verifier translates the candidate back into English **without ever seeing the original English alert**, extracts structured facts, and compares them in a fresh context against the source facts — including a `no_added_instruction` check.
   - Any edit clears verification immediately. Before export, the server re-checks its signed pass for that exact text and confirms the weather service has not updated, cancelled or expired the alert; only then does it produce an unofficial relay and review pack.

## What Our Test Lab Measures

> How often the gate blocks seeded errors planted into real alert translations, and how often it wrongly blocks clean translations. It does not measure how often real translators make mistakes.

- **Vietnamese (`vi`, ground truth = FCC human templates):** Official FCC human translations across 18 alert types serve as clean cases; 8 deterministic corruption types (removed negation, reversed direction, changed location, changed time, changed number, removed action, changed hazard, wrong-hazard transplant) are planted into the translated text.
- **Bengali (`bn`, primary demo language — no FCC template):** Clean cases are machine translations that passed automated checks (and are clearly labeled as not professionally reviewed unless checked under optional R-011 native-reader review).
- **Reporting:** Every metric reports exact counts (`k / n`), 95% Wilson confidence intervals, **rules-only vs. full-gate ablation**, false alarms on clean texts, and the complete list of missed corruptions.

## What Last Mile Cannot Do (Limitations)

- Not a replacement for certified translators or official alert systems.
- Machine translation in lower-resource languages can be unreliable.
- Fluent text can hide subtle errors, and the checks can miss them. We publish our misses: in our test run the gate missed 1 of 80 planted Vietnamese errors (a removed "not") and 0 of 37 Bengali ones; every miss is listed.
- Our catch rate is measured on seeded errors in real alerts, not on naturally occurring mistranslations.
- Population figures are estimates from Census data with margins of error, using area-weighted tract interpolation that assumes people are spread evenly within each tract.
- Census data measures **spoken** English ability, not reading ability.
- Writing and checking use different model families by default (Gemini writes; Claude Sonnet 5.5 checks on the deployed site; the code also supports `gpt-oss-120b` on Groq as the checker; the actual model is shown in the UI and `/api/health`). That reduces shared blind spots but does not remove them; the checks are still models, not a human reader.
- United States alerts only.
- Passing automated checks is not a guarantee of safety.
