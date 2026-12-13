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

- **Checkpoints (Lane A only):** `c0-scaffold` done | `c1-stubs` done (deploy waits on H-1) | `c2-data` done 01:08 (local) | `c3-gate` done 02:21 | `c4-core` pending | `c6-freeze` pending
- **Current task:** A-013 hardening + production deploy (needs H-1 Vercel)
- **Done:** A-000, A-001 (Pranav pre-split), A-002, A-004 + A-005 (re-verified), A-006, A-007, A-008 (01:50), A-009 (01:59), install fix (02:12), A-010 (02:21 gate live), A-017 (02:21 FCC translator), A-011 (02:59 export + UpdateLock), A-014 (03:05 county fallback + gap summary; flag flip waits on Lane B test pin), Groq verifier (03:21, C-B-10, contract v4), A-018 coverage warning wording (03:38), A-016 (04:17 channel formats), A-015 (04:17 households), A-012 (04:17 precompute: bn 360+radio pass, 6 honest fails)
- **Next:** A-013 -> c4-core, flip countyFallback after Lane B pins its test, A-018 fixes
- **Blockers:** Groq free tier daily token cap hit on gpt-oss-120b (429 type tokens): Hari/Svar choose paid Groq, verifier gpt-oss-20b, or Gemini billing. H-1 Vercel: Deployment Protection off + prod env vars (GEMINI_API_KEY, GROQ_API_KEY, VERIFY_SIGNING_SECRET, NWS_USER_AGENT) blocks A-013 deploy and c4-core.
- **Notes:** Generator gemini-3.5-flash-lite (Gemini), verifier groq:openai/gpt-oss-120b (Groq, reasoning low) when GROQ_API_KEY is set; decisions A-009 follow-up.
- **Last updated:** 2026-12-13 04:51 ET
<!-- LANE-A-END -->

---

<!-- LANE-B-START: Only Lane B (Svar) edits between LANE-B-START and LANE-B-END. -->
## Lane B (Product & Evaluation — Svar / `svarpatel-dev`)

- **Current task:** none running; B-009 live run paced for Groq limits (03:45, resumable, upfront estimate; model ids labelled "gpt-oss-120b (on Groq)"). Waiting on GEMINI_API_KEY + GROQ_API_KEY in .env.local
- **Done:** B-000, B-001 (00:49), B-002 (00:52), B-003 (00:55), B-004 (00:58), B-005 (01:04 alert page, map, impact panel), B-006 (01:10 Studio), B-007 (01:13 Verification Center, corruptions, naive vs verified), B-008 (01:16 export panel, stub-safe), B-013 (01:19 Overview, Planned), B-011 (01:23 Honesty Center), B-012 (01:25 Break-it), B-010 (01:33 metrics math, support badges), B-015 (01:42 Preparedness Mode), B-017 (01:48 template concordance), B-018 (01:55 read-aloud), B-014 part 1 (01:41 Playwright e2e, 37 cases at 1280/Pixel 7/375), B-009 part 1 (02:20 harness runner, rules-only run: vi 77/80 seeded errors caught by rules alone, 12/18 clean official texts not passed), B-009 live wiring (02:24, not yet run: needs GEMINI_API_KEY on this Mac), B-014 part 2 tests written (02:29, skip until key), Honesty false-alarm split (02:26)
- **Next:** B-009 part 2 (live run + metrics) after C3 + GEMINI key on this machine; B-014 part 2 (gate-dependent e2e) after C3/A-011; B-016 after freeze. After C3/A-011: re-check Studio, concordance check, naive-vs-verified, export, Break-it and Preparedness compose end to end.
- **Blockers:** none (B-009 part 2 waits on GEMINI_API_KEY + GROQ_API_KEY in this machine's .env.local; command in coord/STATUS-B.md)
- **Notes:** Studio, naive-vs-verified, export and Break-it need an end-to-end re-check after C3/A-011. Fixture responses (zero hash, STUB text or stub-* model ids) never show as results. Honesty/Overview show 'Not measured yet' until B-009 writes data/metrics. B-009 should build its metrics with buildLanguageMetrics from src/core/metrics (B-010).
- **For Research:** 02:20 [AUDIT] in coord/B-to-A.md: vi direction pair misses FCC 'xa' (away from); vi glossary 'emergency' triggers on 'emergency services'.
- **Last updated:** 2026-12-13 03:45 ET
<!-- LANE-B-END -->

---

<!-- RESEARCH-START: Only Research (Pranav) edits between RESEARCH-START and RESEARCH-END. Plain markdown, commit to main. -->
## Research (Content — Pranav / `pranavnaresh11-ui`)

- **Current task:** R-008 / R-009 drafts synced + Research supervision (waiting on C-B-11 / B-009 live metrics, H-1 Vercel public+envs, and C4/C6)
- **Done:** R-001, R-002, R-003, R-004, R-005, R-006, R-007 (all URLs HTTP 200; vi 24 sourced, bn 14 sourced + 5 needsReview); 02:40 contention relay, 03:45 Ida numbers, 03:50 AI wording
- **Next:** R-011 (optional, after B-009), R-010 (judge test after C4), R-008 recording, R-009 final metrics
- **Blockers:** C-B-11 Groq daily token cap blocks B-009 (past 07:30 target; needs Hari/Svar billing decision); Vercel URL still HTTP 302 login wall + Production env vars (needs Pranav/Hari)
- **Supervisor last full check:** 08:19 ET (red)
- **Notes:** checker pid 38908, keepawake pid 32928, last audited ee58e1f, vercel=success (5017d8d/65a4bfe), public=302, repo-only relay.
  DONE 08:19 ET, Pranav's agent: contention log convention (02:40 relay acknowledged)
  DONE 08:19 ET, Pranav's agent: Ida final numbers (929,533 ± 22,008; 36.7% down; 73,101 ± 2,802 bn; B16002 households) + AI wording (Gemini writes; OpenAI's open-weight gpt-oss-120b on Groq checks; desc 1,889 chars) updated across content/
  NEEDS Pranav 08:19 ET: Vercel login wall + env vars, dashboard only — turn OFF Deployment Protection (Production -> HTTP 200); add REQUIRED Production env vars VERIFY_SIGNING_SECRET (openssl rand -base64 32, export fails without it), GEMINI_API_KEY, GROQ_API_KEY, NWS_USER_AGENT; post prod URL here. (Do NOT delete master branch yet per C-B-5.)
- **Last updated:** 2026-12-13 08:19 ET
<!-- RESEARCH-END -->
