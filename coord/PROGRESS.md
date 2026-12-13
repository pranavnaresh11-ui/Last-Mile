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

- **Checkpoints (Lane A only):** `c0-scaffold` done | `c1-stubs` done (deploy waits on H-1) | `c2-data` pending | `c3-gate` pending | `c4-core` pending | `c6-freeze` pending
- **Current task:** re-verify A-004 and A-005 against spec 8.2/8.3, then A-006
- **Done:** A-000, A-001, A-004, A-005 (Pranav/Antigravity pre-split), A-002 (00:45, 22 tests)
- **Next:** A-006, A-007, A-008
- **Blockers:** H-1 (Vercel link needed before deploy / A-013)
- **Notes:** A-002 FYI posted for B-006. Gemini SDK/model swap happens in A-009 (`TEAM.md` O-1).
- **Last updated:** 2026-12-13 00:45 ET
<!-- LANE-A-END -->

---

<!-- LANE-B-START: Only Lane B (Svar) edits between LANE-B-START and LANE-B-END. -->
## Lane B (Product & Evaluation — Svar / `svarpatel-dev`)

- **Current task:** B-002 (alerts list)
- **Done:** B-000, B-001 (00:49, app shell + typed API client, 43 tests green)
- **Next:** B-002, B-003, B-004
- **Blockers:** none
- **Notes:** H-6 decided: B-004 builds on pre-scraped `data/fcc/**`; B-003 recaptures a WEA-type NWS sample. Owns `src/core/nws/**` and `src/app/api/alerts/**` as of `c1-stubs`.
- **Last updated:** 2026-12-13 00:49 ET
<!-- LANE-B-END -->

---

<!-- RESEARCH-START: Only Research (Pranav) edits between RESEARCH-START and RESEARCH-END. Plain markdown, commit to main. -->
## Research (Content — Pranav / `pranavnaresh11-ui`)

- **Current task:** R-001, R-003
- **Done:** none yet
- **Next:** R-004, R-005, R-002
- **Blockers:** none
- **Notes:** Edit `content/**` only (never Lane A or B code per `TEAM.md` O-3). See `coord/A-to-B.md` for Ida NYC top-10 languages (`bn` is #1 non-FCC single language).
- **Last updated:** 2026-12-13 00:37 ET
<!-- RESEARCH-END -->
