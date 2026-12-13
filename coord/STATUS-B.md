# Lane B Status (Product and Evaluation)

Updated: 2026-12-13 02:20 ET

- **Current task:** none running; B-009 part 1 finished
- **Done:** B-000, B-001 (00:49), B-002 (00:52 alerts list), B-003 (00:55 live NWS feed), B-004 (00:58 FCC answer key), B-005 (01:04 alert page: MapLibre map, impact panel with PUMA split wording, language table linking supported languages to the Studio), B-006 (01:10 Studio: live budget bar, phone cut-off, edit clears verification, stub results never shown as a status), B-007 (01:13 Verification Center, src/core/harness/corrupt.ts with all 8 corruption types, naive vs verified), B-008 (01:16 export panel against the A-011 stub; fixture results can never show as a pass), B-013 (01:19 Overview with demo impact and honest 'Not yet measured', Planned page), B-011 (01:23 Honesty Center: real metrics only, 'Not measured yet' until B-009, Research copy rendered verbatim), B-012 (01:25 Break-it page: plant-an-error buttons on sourced word lists, server verdict only), B-010 (01:33 metrics math: Wilson, rates, case aggregation, ablation; 15.6 support badges in the language table, Studio and Verification Center, 'not yet measured' until B-009), B-015 (01:42 Preparedness Mode: click-to-draw map, simulation impact, gap flag, sample FCC warnings, compose with no export), B-017 (01:48 template concordance: official FCC translation beside the draft, same-gate check, token-aware word overlap), B-018 (01:55 read-aloud for the radio script: browser speechSynthesis with ttsLang, honest no-voice message, nothing sent to a server), B-014 part 1 (01:41: Playwright e2e for every page that does not need the real gate; 37 cases on desktop, Pixel 7 and 375 px; fixed a phone-width overflow in the Studio translator menu), B-009 part 1 (02:20: src/core/harness/cases.ts + runner.ts, scripts/harness/run.ts with --mode rules-only|mock-ai|live; rules-only run on the Vietnamese FCC set; live mode waits on A-010 runGate).
- **Next (in order):** B-009 part 2 (live run, real metrics) after C3 + GEMINI key on this machine; B-014 part 2 (gate-dependent e2e) after C3/A-011; B-016 after freeze. After C3/A-011: re-check Studio, concordance check, naive-vs-verified, export, Break-it and Preparedness compose end to end.
- **Blockers:** none for this chain. B-009 needs C3 and the Gemini key (H-3).
- **For Research:** Bengali sources fixed by Pranav at 01:10 (thanks). Nothing open.
- **Deployed URL:** not connected yet (TEAM.md H-1).

## Waiting on Svar

- H-1 Vercel link (production branch main): no deployed URL yet.
- H-3 for Svar's machine: GEMINI_API_KEY needed in .env.local to run the live harness (B-009 part 2). Never commit it.
- Decision for humans: 8 of 18 official Vietnamese FCC templates are over 360 characters, so in the wea360 harness they fail char_limit and count as clean false alarms. Keep as is (honest: they do not fit a phone alert) or measure clean Vietnamese texts against the radio/flyer format? Default if no answer: keep and explain on the Honesty Center.
- TEAM.md table: H-6 (decided, see docs/decisions/B.md) and H-7 (default branch is main) can be marked done by a human.
