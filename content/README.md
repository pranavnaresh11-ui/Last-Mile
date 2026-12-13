# content/ (research teammates only)

Only the two research teammates edit this folder. The AI agents only read it.

| File | Task | Schema (docs/BUILD_SPEC.md) |
|---|---|---|
| `facts.md` | R-001, R-002 | free text: confirmed facts with exact quotes, URLs, dates; demo language decision |
| `languages/bn.json`, `languages/vi.json` | R-003 | section 6.12 `LanguageConfigSchema`; example in section 14.3 |
| `glossary/bn.json`, `glossary/vi.json` | R-004 | section 6.12 `GlossarySchema` |
| `must-preserve.json` | R-005 | section 6.12 `MustPreserveSchema` |
| `copy/method.md`, `copy/competitors.md`, `copy/operations.md` | R-006 | free text; competitor table in section 20.5 |
| `SOURCES.md` | R-007 | list with access dates; start from section 22 |
| `human-review/bn.json` | R-011 (optional) | section 6.12 `HumanReviewSchema`; no names or personal data |
| `submission.md` | R-009 | final form text |

Rules:
- Every word list item, glossary term and fact needs a source: a URL you opened yourself, the FCC template file ("FCC template: <alert type> (<language>)"), or "Native speaker review (R-011)".
- Not sure? Use `"status": "needsReview"` (glossary) or leave it out. Unconfirmed items are excluded from the checks, which is fine.
- Validate JSON before committing (paste into any JSON validator). The app's `/api/health` lists files that fail to load.
- Commit message format: `[R-003] bn language data`.
