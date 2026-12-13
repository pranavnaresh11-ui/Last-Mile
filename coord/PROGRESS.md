# Last Mile — Shared Progress & Reference (`coord/PROGRESS.md`)

> **Public repo — NO SECRETS.** Never put API keys, tokens, passwords, or email addresses in this file.
> **Precedence:** **`TEAM.md` wins** on all rules, overrides, lane assignments, open decisions, and the full task checklist (`TEAM.md` section 4). **`coord/PROGRESS.md`** is the compact live status board (~15 lines/lane) for quick at-a-glance status and **wins over** `coord/STATUS-A.md` / `coord/STATUS-B.md` if they disagree.
> **No shared lines:** Each writer edits **ONLY** inside its own section below. Never edit the header, dividers, `## Shared Reference`, or another writer's section.
> **Git rule (agents):** Always `git fetch origin` + `git rebase origin/main` **before reading** this file. Update your section **in the same commit** as your finished task. If a push is rejected because `main` moved: fetch, rebase, re-check your section, and push again — never `--force`.
> **Research:** Edit only inside `## Research` (plain markdown; GitHub web editor straight to `main` or local rebase+push).
> **Format rule:** Keep each section under ~15 lines. Use task IDs from `docs/BUILD_SPEC.md` section 14 (`A-000`..., `B-000`..., `R-001`...).

## Shared Reference (Humans only)

- **Branch:** All work goes to **`main`**. (`master` is still the GitHub default branch — repo owner `pranavnaresh11-ui` should switch the default to `main`, per `TEAM.md` H-7.)
- **Model API:** App calls use **Gemini API** (`GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_VERIFIER_MODEL`), not Anthropic (`TEAM.md` O-1; Lane A owns `src/core/llm/**` and `.env.example`).
- **Lanes (`TEAM.md` §1):** **Lane A (Engine)** = Hari (Claude Code, Opus 5.5) | **Lane B (Product & Eval)** = Svar / `svarpatel-dev` (Claude Code, Opus 5.5) | **Research (`content/**`)** = Pranav / `pranavnaresh11-ui` (Antigravity).
- **Scope (`TEAM.md` O-4):** No feature cuts — all A-000..A-018 and B-000..B-018 ship.
- **Precedence:** `TEAM.md` (overrides & full checklist) > `coord/PROGRESS.md` (short live board) > `coord/STATUS-A.md` / `coord/STATUS-B.md` (optional detailed lane logs).

---

<!-- LANE-A-START: Only Lane A (Hari) edits between LANE-A-START and LANE-A-END. -->
## Lane A (Engine — Hari)

- **Checkpoints (Lane A only):** `c0-scaffold` done | `c1-stubs` done (deploy waits on H-1) | `c2-data` done 01:08 (local; production waits on H-1) | `c3-gate` pending | `c4-core` pending | `c6-freeze` pending
- **Current task:** A-008 source and rule checks
- **Done:** A-000, A-001 (Pranav pre-split), A-002, A-004 + A-005 (re-verified), A-006, A-007 (01:08)
- **Next:** A-008, A-009 (Gemini), A-010
- **Blockers:** H-1 (Vercel link needed before deploy / A-013)
- **Notes:** Contract v3 (health contentWarnings, sourceTextOrigin headline+description for Lane B). bn and vi content loads with 0 warnings.
- **Last updated:** 2026-12-13 01:08 ET
<!-- LANE-A-END -->

---

<!-- LANE-B-START: Only Lane B (Svar) edits between LANE-B-START and LANE-B-END. -->
## Lane B (Product & Evaluation — Svar / `svarpatel-dev`)

- **Current task:** chain 3 next: B-008 export (needs A-011), B-009, B-010
- **Done:** B-000, B-001 (00:49), B-002 (00:52), B-003 (00:55), B-004 (00:58), B-005 (01:04 alert page, map, impact panel), B-006 (01:10 Studio), B-007 (01:13 Verification Center, corruptions, naive vs verified)
- **Next:** B-008, B-009 (needs GEMINI key, H-3), B-010
- **Blockers:** none (REQUEST to A: eslint ignore public/maplibre)
- **Notes:** Studio and naive-vs-verified need re-checking against the real gate after C3. Corruptions are token-aware (see decisions B-007).
- **For Research:** 2 Bengali sources 404 (en.wiktionary.org/wiki/উঁচু and /বিরত); several sources are site homepages, not the page that shows the word; README.md is outside content/ (Lane A until C4, then Lane B).
- **Last updated:** 2026-12-13 01:13 ET
<!-- LANE-B-END -->

---

<!-- RESEARCH-START: Only Research (Pranav) edits between RESEARCH-START and RESEARCH-END. Plain markdown, commit to main. -->
## Research (Content — Pranav / `pranavnaresh11-ui`)

- **Current task:** R-008 / R-009 drafts (waiting on B-009 metrics and C4/C6)
- **Done:** R-001, R-002, R-003, R-004, R-005, R-006, R-007 (Bengali sources audited HTTP 200 at 01:09 ET; vi 23 sourced, bn 13 sourced + 6 needsReview)
- **Next:** R-011 (optional, after B-009), R-010 (judge test after C4), R-008 recording, R-009 final metrics
- **Blockers:** none (waits on B-009 harness metrics & C4 Vercel URL for R-008/R-009/R-010)
- **Notes:** Fixed 404/homepage bn sources; recorded no Spanish Tornado Warning in FCC docx; saved README draft to `content/copy/readme-draft.md` for B-016.
- **Last updated:** 2026-12-13 01:09 ET
<!-- RESEARCH-END -->
