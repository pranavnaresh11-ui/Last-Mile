# TEAM.md: team overrides, open decisions and the live tracker

**Every AI agent on this repo (both Claude lanes and Antigravity) reads this file LAST,** after `AGENTS.md`, `docs/BUILD_SPEC.md` and `coord/REPO-MAP.md`. Where this file disagrees with any of them, **this file wins**. Re-read it after every `git pull`; humans may change it at any time.

Who may edit this file: the humans (Hari, Svar, Pranav) may edit anything. Agents may edit **only their own tracker section** in part 4 (tick boxes, add a time, add a one-line note). Never touch another lane's section, so rebases stay conflict-free.

---

## 1. Who is who

| Role | Person | Tool | Computer |
|---|---|---|---|
| **Lane A (Engine)** | Hari | Claude Code / T3 Code, **Claude Opus 5.5** | Computer 1 |
| **Lane B (Product and Evaluation)** | Svar | Claude Code / T3 Code, **Claude Opus 5.5** | Computer 2 |
| **Research (all R tasks)** | Pranav | **Antigravity** | Computer 3 |

Three computers, one role each. Nobody runs two lanes in one folder; `RUNBOOK.md` step 4b (one computer) does not apply.

---

## 2. Overrides (these replace what the spec, AGENTS.md, RUNBOOK.md and PROMPTS.md say)

### O-1. Model providers: Gemini writes, Groq checks, Claude is the fallback
The app's own model calls use different model families, primary first:

- **Writer (composer):** Google Gemini (`GEMINI_API_KEY`, `gemini-3.5-flash-lite`).
- **Checker (extractor, back-translation, comparator):** OpenAI's open-weight `gpt-oss-120b` on Groq (`GROQ_API_KEY`, `groq:openai/gpt-oss-120b`).
- **Fallback:** when a primary runs out (quota or daily-cap errors), that call switches to Anthropic's Claude (`ANTHROPIC_API_KEY`). Writer and checker are never the same model; if both end up on Claude they use different Claude models and the UI shows the "same vendor" limitation.
- **Honest labels:** the model that actually answered is recorded in each result, the export record and the metrics, and shown in the UI and `/api/health`. The B-009 metrics run pins one checker (no fallback) so the published miss rate comes from a single model.
- **Separate calls, separate context;** the checker never sees the source when back-translating (AGENTS.md rule 5).
- **No key means no crash:** model checks show "could not run" and demo mode keeps working.
- **Keys are server-only:** never in client code, the repo, logs or error messages.
- **Wording:** video, submission and README name the real runtime models. Coding agents (Claude Code with Claude Opus 5.5) are declared separately in O-6.

### O-2. Coding agents run Claude Opus 5.5
Both lanes use **Claude Opus 5.5**, not Fable 5.2 as RUNBOOK step 7 says. Research uses Antigravity.

### O-3. Research is one person: Pranav, using Antigravity
- Pranav owns **every** R task (R-001 to R-011), including both the Vietnamese and the Bengali halves of R-003 and R-004, the video (R-008) and the judge test (R-010). Antigravity can do the searching and drafting, but Pranav confirms every item against its source (spec 14.3).
- He works in his own clone and edits **only `content/**`**. Commit messages look like `[R-003] bn language data`. Before every push, run `git fetch && git rebase origin/main`, then `git push origin HEAD:main`. Never force-push.
- He posts in the team chat when each content file lands.
- **History note:** before the lanes were assigned, Pranav's Antigravity session ran **A-000, A-001, A-004 and A-005** (tags `c0-scaffold` and `c1-stubs` exist), and in commit `93c790c` it also added Lane B files (`scripts/fcc/**`, `data/fcc/**`, `scripts/nws/**`, see H-6). From now on, Lane A is Hari's Claude session only, and Lane A re-verifies A-004 and A-005 against the spec rather than redoing them. Antigravity must not touch Lane A or Lane B files from now on.

### O-4. No cutting features
- **Spec section 21.2 (cut order) is cancelled.** Every Lane A task (A-000 to A-018) and every Lane B task (B-000 to B-018, including B-015 Preparedness Mode, B-017 template concordance and B-018 read-aloud) ships.
- **If a lane falls more than 45 minutes behind:** tell the humans, then move a NEXT task to the less busy lane (allowed by RUNBOOK section 4 as long as its files can move cleanly). Log the move in both outboxes and in part 4 of this file.
- Freeze (10:00 AM ET) and the deadline (1:00 PM ET) do not move. AGENTS.md rule 10 still applies: a feature that is not working at freeze is labeled "Planned", never shipped as a broken button. That is the honesty rule, not a cut, and the goal is that nothing reaches it.

### O-5. Pixel Agent Deck files
`CONTEXT.md` stays at the root. Nobody edits it except Hari through Pixel Agent Deck. The old Pixel Agent Deck README is archived at `docs/archive/README-pixel-agent-deck.md`. The Pixel Agent Deck `work/` folder convention is **not** used; the kit's layout (`coord/`, `docs/decisions/`) is.

### O-6. AI tools declaration (spec 20.4)
Use these facts: Claude Code with Claude Opus 5.5 built Lanes A and B. Antigravity was used for research and for the initial scaffold (A-000, A-001). The app itself calls the Gemini API (with the model ids from O-1) for drafting and for the independent verifier.

---

## 3. Open decisions and human to-dos

Agents: **do not block on these.** Keep working, use the stated fallback, and list the item under "Blockers" in your STATUS file if it holds up a checkpoint.

| # | Item | Owner | Status | Fallback until it is decided |
|---|---|---|---|---|
| H-1 | **Who links Vercel to the repo** (RUNBOOK step 6, with the env vars from O-1) | TBD | open | Develop locally. C1 "stubs deployed" is waiting on this. A-013 and the production checkpoints C3 and C4 need it, so it must be done before A-013 |
| H-2 | **Contact email for `NWS_USER_AGENT`** | TBD | open | Use `(LastMile hackathon, contact pending)` locally. Agents never invent an email. Set the real one in Vercel before C4 |
| H-3 | `GEMINI_API_KEY` in `.env.local` on Computer 1 (A precompute) and Computer 2 (B harness), plus a spend cap on the Google project | Hari | open | Without it the app runs in demo mode with model checks set to `skip` |
| H-4 | `VERIFY_SIGNING_SECRET`: a different random value per machine and in Vercel (`openssl rand -base64 32`) | each engineer | open | none: required |
| H-6 | Pranav's commit `93c790c` added Lane B files: the FCC template scrape (`scripts/fcc/parse.ts`, `data/fcc/*`) and an NWS sample (`scripts/nws/*`). **Svar decides** whether B-003 and B-004 build on them or replace them | Svar | open | Lane B owns those paths; Lane A does not touch them |
| H-7 | GitHub's default branch is `master`, but everyone pushes to **`main`** (it is ahead). Set the default branch to `main` and point Vercel's production branch at `main` | repo owner (Pranav) | open | Always push to `main`; ignore `master` |
| H-5 | Choose which Vercel env sets `LIVE_GENERATION` (spec default is `off` on production) | team | open | `off` |

---

## 4. Tracker (each owner ticks only their own section)

Format: `- [x] ID title (done HH:MM ET)`. For work in progress: `- [ ] ID title (IN PROGRESS since HH:MM)`. For a block: `(BLOCKED: reason)`.

### Checkpoints (Lane A ticks these and creates the tags)
- [x] C0 scaffold `c0-scaffold`
- [x] C1 contracts frozen and stubs `c1-stubs` (deploy waits on H-1)
- [x] C2 real demo alert and impact `c2-data` (done 01:08 ET locally; production waits on H-1)
- [x] C3 gate live `c3-gate` (done 02:21 ET locally; production waits on Vercel env vars)
- [x] C4 core flow on production `c4-core` (done 09:42 ET: 5132ead live, logged out; every page 200, 8 demo composes served, export ok, tampered text rejected)
- [ ] C5 judge test (8:15 AM)
- [ ] C6 freeze `c6-freeze` (10:00 AM)
- [ ] Submitted (12:30 PM)

### Lane A (Hari)
- [x] A-000 Repository bootstrap and audit (done by Pranav/Antigravity)
- [x] A-001 Contracts, fixtures, stub routes (done by Pranav/Antigravity)
- [x] A-002 Character limits and encoding (done 00:45 ET)
- [x] A-004 Demo snapshot: Hurricane Ida NYC replay (done by Pranav/Antigravity 00:23; Lane A re-verifies against spec 8.2)
- [x] A-005 Census build (done by Pranav/Antigravity 00:23, uses PUMA-level B16001 shares; Lane A re-verifies against spec 8.3 and 3.2)
- [x] A-006 Impact engine and impact routes (done 00:58 ET; C2 tag waits on B-003)
- [x] A-007 Language content loader and `/api/languages` (done 01:08 ET)
- [x] A-008 Source and rule checks (done 01:50 ET)
- [x] A-009 Model layer, **Gemini** per O-1 (5:10 AM) (done 01:59 ET)
- [x] A-010 Gate orchestration, compose, verify, tokens → C3 (5:50 AM) (done 02:21 ET)
- [x] A-011 UpdateLock and export (6:30 AM) (done 02:59 ET)
- [x] A-012 Demo precompute (7:00 AM) (done 04:17 ET)
- [ ] A-013 Hardening and production deploy → C4 (7:30 AM) (IN PROGRESS: local part done 04:51 ET; site public; BLOCKED on Vercel Production env vars + redeploy)
- [x] A-017 FCC template translator (8:00 AM) (done 02:21 ET)
- [x] A-016 Channel formats: SMS, radio, flyer (8:30 AM) (done 04:07 ET)
- [x] A-014 County fallback and gap summary (9:15 AM) (done 03:05 ET)
- [x] A-015 Zero-English households, B16002 (9:45 AM) (done 04:07 ET)
- [ ] A-018 Bug fixes from the judge test (whenever filed)

### Lane B (Svar)
- [x] B-000 Plan and wait for scaffold
- [x] B-001 App shell, design system, API client (done 00:49 ET)
- [x] B-002 Alerts list page (done 00:52 ET)
- [x] B-003 Live NWS feed (done 00:55 ET)
- [x] B-004 FCC template answer key (done 00:58 ET)
- [x] B-005 Alert page: map and impact panel (done 01:04 ET)
- [x] B-006 Translation Studio, budget bar, phone preview (done 01:10 ET)
- [x] B-007 Verification Center and naive-vs-verified (done 01:13 ET)
- [x] B-008 Export, review and relay pack (done 01:16 ET, against A-011 stub)
- [x] B-009 Harness runner (7:20 AM) (DONE 10:03 ET, 9ded61f: vi 79/80, bn 37/37; Claude Sonnet 5.5 checker)
- [x] B-010 Metrics math, ablation, support badges (done 01:33 ET)
- [x] B-011 Honesty Center (done 01:23 ET; shows 'Not measured yet' until B-009)
- [x] B-012 Break-it page (done 01:25 ET)
- [x] B-013 Overview and Planned pages (done 01:19 ET)
- [x] B-014 End-to-end tests (9:35 AM) (DONE 11:28 ET: full Playwright vs production 157 passed / 0 failed / 5 skipped)
- [x] B-015 Preparedness Mode (done 01:42 ET)
- [x] B-016 README (10:00 to 10:30 AM) (DONE 12:08 ET: live URL, measured B-009 results, every miss, who-else section, AI tools incl. Codex/Fable, 4-member team, final-hour features)
- [x] B-017 Template concordance in the Studio (done 01:48 ET)
- [x] B-018 Read-aloud for the radio script (done 01:55 ET)

### Research (Pranav)
- [x] R-001 Fact-check spec 3.2 → `content/facts.md` (done 00:55 ET; synced B-003/B-004 01:09 ET; final A-014/A-015 Ida numbers 08:19 ET)
- [x] R-003 bn and vi language data → `content/languages/{bn,vi}.json` (done 00:55 ET; bn URLs HTTP 200 01:09 ET; vi +xa per harness audit 02:25 ET)
- [x] R-002 Confirm the demo language → `content/facts.md` (done 00:55 ET; final Ida count 08:19 ET: bn primary 73,101 ± 2,802, vi answer key)
- [x] R-004 bn and vi glossaries, 15 to 30 entries each → `content/glossary/{bn,vi}.json` (done 00:55 ET; audited 02:25 ET: vi 24 sourced, bn 14 sourced + 5 needsReview)
- [x] R-005 Must-preserve checklist → `content/must-preserve.json` (done 01:04 ET; all 18 FCC alert types)
- [x] R-006 Method, limitations, competitors, operations copy → `content/copy/*.md` (done 00:55 ET; synced 08:54 ET for Claude/Groq checker & final 36.7% Ida numbers)
- [x] R-007 Sources list → `content/SOURCES.md` (done 00:55 ET; verified links updated 01:09 ET)
- [ ] R-008 Video script (8:00 AM), recorded and uploaded unlisted (11:15 AM) (script final 10:58 ET in `content/submission.md`; recording + upload is a human step)
- [ ] R-011 Optional Bengali reader check → `content/human-review/bn.json` (8:00 AM; waits on B-009)
- [ ] R-010 Judge test on two devices, logged out (desktop 10:52 ET + phone-size emulation 16:25 ET on production done; bugs fixed on main, rest filed for Lane A in coord/PROGRESS.md; a real-phone pass is still recommended)
- [x] R-009 Submission text → `content/submission.md` (done 10:58 ET: real B-009 numbers, 1,971 chars < 2,000, prod URL, run-2 video story)

### Task moves between lanes (append only)
- (none yet)
