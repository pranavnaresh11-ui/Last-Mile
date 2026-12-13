# Research Content Directory (`content/`)

> **Owner**: Research teammates (**R**) only. Coding agents read from `content/` and never edit it.
> You may edit files directly via the GitHub web editor.

## Sourcing Rules

Every linguistic item (negation markers, direction pairs, AM/PM words, glossary entries) **must** include a `source` matching `src/contracts/content.ts`:
- A valid URL (`https://...`) to an official or reputable reference (e.g., NYC Emergency Management, US agency publications, reputable dictionaries), OR
- `"FCC template: <Alert Type> (<lang>)"`, OR
- `"Native speaker review ..."` recorded in `content/human-review/<code>.json`.

Mark any unconfirmed glossary entry with `"status": "needsReview"` (it will be excluded from automated gate checks until confirmed).

## Files to Create

| Task | Output File(s) | Due (ET) | Summary |
| --- | --- | --- | --- |
| R-001 | `content/facts.md` | 2:00 AM | Fact-check Section 3.2 unverified claims against primary sources with exact quotes & URLs |
| R-003 | `content/languages/bn.json`, `content/languages/vi.json` | 2:30 AM (critical) | Language configs matching `LanguageConfigSchema` (`src/contracts/content.ts`) |
| R-004 | `content/glossary/bn.json`, `content/glossary/vi.json` | 3:30 AM | 15–30 sourced emergency terms per language matching `GlossarySchema` |
| R-005 | `content/must-preserve.json` | 3:30 AM | Must-preserve checklist per `alertTypeKey` matching `MustPreserveSchema` |
| R-002 | `content/facts.md` | 3:30 AM | Confirm main demo language from A-006 top-10 list (default candidate: `bn`) |
| R-006 | `content/copy/method.md`, `content/copy/competitors.md`, `content/copy/operations.md` | 6:00 AM | Honesty & method copy, competitor table, operational split |
| R-007 | `content/SOURCES.md` | 6:00 AM | Complete sources list with access dates |
| R-011 | `content/human-review/bn.json` (optional) | 8:00 AM | Native reader checks 10 Bengali outputs (no personal names) |
| R-009 | `content/submission.md` | 11:30 AM | Final submission text (< 2,000 chars), phrase connection, sources, AI declaration |
