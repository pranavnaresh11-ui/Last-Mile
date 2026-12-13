# Lane B Status (Product and Evaluation)

Updated: 2026-12-13 01:41 ET

- **Current task:** none running; B-014 part 1 finished
- **Done:** B-000, B-001 (00:49), B-002 (00:52 alerts list), B-003 (00:55 live NWS feed), B-004 (00:58 FCC answer key), B-005 (01:04 alert page: MapLibre map, impact panel with PUMA split wording, language table linking supported languages to the Studio), B-006 (01:10 Studio: live budget bar, phone cut-off, edit clears verification, stub results never shown as a status), B-007 (01:13 Verification Center, src/core/harness/corrupt.ts with all 8 corruption types, naive vs verified), B-008 (01:16 export panel against the A-011 stub; fixture results can never show as a pass), B-013 (01:19 Overview with demo impact and honest 'Not yet measured', Planned page), B-011 (01:23 Honesty Center: real metrics only, 'Not measured yet' until B-009, Research copy rendered verbatim), B-012 (01:25 Break-it page: plant-an-error buttons on sourced word lists, server verdict only), B-010 (01:33 metrics math: Wilson, rates, case aggregation, ablation; 15.6 support badges in the language table, Studio and Verification Center, 'not yet measured' until B-009), B-015 (01:42 Preparedness Mode: click-to-draw map, simulation impact, gap flag, sample FCC warnings, compose with no export), B-017 (01:48 template concordance: official FCC translation beside the draft, same-gate check, token-aware word overlap), B-018 (01:55 read-aloud for the radio script: browser speechSynthesis with ttsLang, honest no-voice message, nothing sent to a server), B-014 part 1 (01:41: Playwright e2e for every page that does not need the real gate; 37 cases on desktop, Pixel 7 and 375 px; fixed a phone-width overflow in the Studio translator menu).
- **Next (in order):** B-009 after C3 + GEMINI key (H-3); B-014 part 2 (gate-dependent e2e) after C3/A-011; B-016 after freeze. After C3/A-011: re-check Studio, concordance check, naive-vs-verified, export, Break-it and Preparedness compose end to end.
- **Blockers:** none for this chain. B-009 needs C3 and the Gemini key (H-3).
- **For Research:** Bengali sources fixed by Pranav at 01:10 (thanks). Nothing open.
- **Deployed URL:** not connected yet (TEAM.md H-1).

## Waiting on Svar

- H-1 Vercel link (production branch main): no deployed URL yet.
- H-3 Gemini key (Hari): B-009 harness and C3 need it.
- TEAM.md table: H-6 (decided, see docs/decisions/B.md) and H-7 (default branch is main) can be marked done by a human.
