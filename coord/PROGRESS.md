# Last Mile — Shared Progress & Reference (`coord/PROGRESS.md`)

> **Public repo — NO SECRETS.** Never put API keys, tokens, passwords, or email addresses in this file.
> **Authoritative status board:** This is the live cross-team progress board. If this file and `coord/STATUS-A.md` / `coord/STATUS-B.md` ever disagree, **this file wins**.
> **No shared lines:** Each writer edits **ONLY** inside its own section below. Never edit the header, dividers, `## Shared Reference`, or another writer's section.
> **Git rule (agents):** Always `git fetch origin` + `git rebase origin/main` **before reading** this file. Update your section **in the same commit** as your finished task. If a push is rejected because `main` moved: fetch, rebase, re-check your section, and push again — never `--force`.
> **Research teammates:** Edit only inside `## Research` using plain markdown in the GitHub web editor and commit straight to `main`.
> **Format rule:** Keep each section under ~15 lines. Use task IDs from `docs/BUILD_SPEC.md` section 14 (`A-000`..., `B-000`..., `R-001`...).

## Shared Reference (Humans only)

- **Branch:** All work goes to **`main`**. (`master` is still the GitHub default branch — repo owner `pranavnaresh11-ui` should switch the GitHub default branch to `main`.)
- **Model API:** The app's model layer uses a **Gemini API key**, not Anthropic (`docs/BUILD_SPEC.md` assumes Anthropic; **Lane A** owns updating `src/core/llm/**` and `.env.example`).
- **Lanes:** Lane A (Engine) = `pranavnaresh11-ui`'s agent | Lane B (Product & Evaluation) = `svarpatel-dev`'s agent | Research (`content/**`) = human teammates.
- **Relation to `STATUS-A.md` / `STATUS-B.md`:** `coord/PROGRESS.md` is the canonical overview and wins on any disagreement; `coord/STATUS-A.md` and `coord/STATUS-B.md` are kept as optional detailed lane logs.

---

<!-- LANE-A-START: Only Lane A edits between LANE-A-START and LANE-A-END. -->
## Lane A (Engine — `pranavnaresh11-ui`)

- **Checkpoints (Lane A only):** `c0-scaffold` done | `c1-stubs` done | `c2-data` pending | `c3-gate` pending | `c4-core` pending | `c6-freeze` pending
- **Current task:** none (between tasks)
- **Done:** A-000, A-001, A-004, A-005
- **Next:** A-002, A-006, A-007
- **Blockers:** none
- **Notes:** Tags `c0-scaffold` and `c1-stubs` pushed. Owns Gemini API key switch in `src/core/llm/**` and `.env.example`.
- **Last updated:** 2026-12-13 00:31 ET
<!-- LANE-A-END -->

---

<!-- LANE-B-START: Only Lane B edits between LANE-B-START and LANE-B-END. -->
## Lane B (Product & Evaluation — `svarpatel-dev`)

- **Current task:** B-001
- **Done:** B-000
- **Next:** B-002, B-003, B-004
- **Blockers:** none
- **Notes:** Starting B-001 against A-001 fixtures. Owns `src/core/nws/**` and `src/app/api/alerts/**` as of `c1-stubs`.
- **Last updated:** 2026-12-13 00:31 ET
<!-- LANE-B-END -->

---

<!-- RESEARCH-START: Research teammates edit ONLY between RESEARCH-START and RESEARCH-END. Plain markdown, commit to main. -->
## Research (Content — humans, GitHub web editor)

- **Current task:** R-001, R-003
- **Done:** none yet
- **Next:** R-004, R-005, R-002
- **Blockers:** none
- **Notes:** Edit `content/**` only. See `coord/A-to-B.md` for Ida NYC top-10 languages (Bengali `bn` is #1 non-FCC single language).
- **Last updated:** 2026-12-13 00:31 ET
<!-- RESEARCH-END -->
