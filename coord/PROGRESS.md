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

- **Checkpoints (Lane A only):** `c0-scaffold` done | `c1-stubs` done (deploy waits on H-1) | `c2-data` done 01:08 (local) | `c3-gate` done 02:21 | `c4-core` done 09:42 | `c6-freeze` cancelled (Hari 09:25: no freeze)
- **Current task:** waiting for the R-B-9 polish handoff (~12:00); R-010 fixes as filed
- **Done:** A-000, A-001 (Pranav pre-split), A-002, A-004 + A-005 (re-verified), A-006, A-007, A-008 (01:50), A-009 (01:59), install fix (02:12), A-010 (02:21 gate live), A-017 (02:21 FCC translator), A-011 (02:59 export + UpdateLock), A-014 (03:05 county fallback + gap summary; flag flip waits on Lane B test pin), Groq verifier (03:21, C-B-10, contract v4), A-018 coverage warning wording (03:38), A-016 (04:17 channel formats), A-015 (04:17 households), A-012 (04:17 precompute: bn 360+radio pass, 6 honest fails)
- **Next:** R-B-9 polish at Research's handoff (~12:00); R-010 fixes as filed
- **Blockers:** Vercel deploy rate limit (R-B-19, Pranav) blocks new deploys; Lane A batches pushes.
- **Notes:** Contract v6 (factMatches, blockedBy, units level/countLabel). O-1 provider order + 429 fallback (R-B-3). Demo run 2 served (10:18); run 1 kept.
- **Last updated:** 2026-12-13 10:34 ET
<!-- LANE-A-END -->

---

<!-- LANE-B-START: Only Lane B (Svar) edits between LANE-B-START and LANE-B-END. -->
## Lane B (Product & Evaluation — Svar / `svarpatel-dev`)

- **Current task:** Planned-items build (workflow: 8 builders + integrator, branches planned/*). B-009 ready for the Claude checker (e6c9adf): needs GEMINI_API_KEY + ANTHROPIC_API_KEY in .env.local on Svar's Mac; full sample, ~105-136 min, ~$17-21 estimated on Opus 5.5.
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

- **Current task (10:58 ET):** Research now runs on Claude Code (Antigravity out of usage). No UI work (R-B-22: all UI is Lane A's). Doing R-009, R-010 bug fixes, minor content fixes.
- **Done:** R-001..R-007 (8 languages: bn, vi, es, fr, ht, ru, ko, ar; 0 contentWarnings); R-B-1 (Vercel verified); R-B-2 (all 9 Planned items merged); R-B-7; R-B-8; R-B-11; R-B-12 (docs/design/ui-copy.md); R-B-19 resolved (obsolete, prod now https://lastmile-alerts.vercel.app); R-009 submission text final (desc 1,971 chars < 2,000; run-2 story in video script)
- **R-010 judge test (prod, logged out, 10:52 ET):** all pages 200, no console errors. Fixed on main: Studio in demo opened on Spanish (no precomputed draft, so the first "Load precomputed draft" click gave 403 "Live generation is turned off"); now opens on Bengali, and languages without drafts show a plain note. Flyer tab said "not precomputed" though bn/vi flyers are served; now loads. COPY.tagline/limitations still said "test run pending" and "Groq checks"; fixed in src/contracts/copy.ts.
- **For Lane A (not fixed, files changed on ui/redesign):** src/app/layout.tsx:13 metadata still "(test run pending)"; Overview "Right now, inside active NWS warnings: about 0 people ... (estimate, none level)" shows when no warnings are active: hide it when the estimate is 0 / level none. Site shows floored rates (98.7%, CI 93.2-99.7) while README/submission round (98.8%, 93.3-99.8): pick one.
- **Languages (11:25 ET):** 8 -> 58. Fully sourced from FCC templates: de, it, pt, tl, hi (clean FCC texts pass the new rule checks except template gaps; see content/SOURCES.md). 45 partial, untested (name/script/digits only, no word lists; negation/direction/glossary checks skip): Census pl, ur, pa, el, he, fa, hbs, gu, ta, hy, te, nv, hmn + 32 others. Ida impact now marks 26 Census languages supported (was 8). Spaceless scripts (zh, ja, th, lo, km, my) still out.
- **For Lane A:** for the 45 partial languages, negation_marker only skips, so a draft can reach "Passed automated checks" on model checks alone. Consider returning needs_human when a language has no sourced negation words (spec 11.x says skip, so not changed by Research).
- ACK R-A-4 11:25 ET (done by Lane B at 11:00, thanks). ACK R-A-6 11:25 ET (run-2 story is in content/submission.md).
  DONE old Vercel project Git disconnected (11:19 ET, Pranav via dashboard; project kept as frozen backup). Local Last-Mile checkout origin now https://github.com/svarpatel-dev/Last-Mile.git
- **R-010 phone pass (16:25 ET, prod, 375x812 Android emulation, logged out):** Overview, alert page + map, Studio (bn 360 loads and passes, bn SMS blocked for dropped 'turn around'), Honesty, Check: no horizontal page scroll, no app console errors. Found: Check (Break it) and Prepare defaulted to the alphabetically first language, which became Amharic (partial) after the language add; fixed: /api/languages lists sourced languages first, and Check opens on a precomputed demo language (bn). Real-phone pass still recommended.
- **DONE R-B-23 (16:25 ET): Research fully done** for agent work (R-001..R-007, R-009, R-010 desktop + phone-size, language add, copy/Studio fixes). Remaining are human-only: R-008 video recording + unlisted upload; who records and who submits (Pranav to confirm in chat); repo About website -> https://lastmile-alerts.vercel.app (Svar, now repo owner); R-011 optional Bengali reader check.
- **Next:** R-008 video recording (human); R-011 Bengali reader check (human, optional)
- **Blockers:** none
  ACK R-B-1 09:41 ET
  DONE R-B-1 09:48 ET: verified logged-out on https://last-mile-git-main-pranavnaresh11-uis-projects.vercel.app — /api/health modelChecksAvailable=true, generator=gemini-3.5-flash-lite, verifier=claude:claude-sonnet-5-5, stubs=false; /api/compose (vi wea360 demo) passed_automated with token; /api/export ok=true with body & record.
  ACK R-B-2 09:41 ET
  DONE R-B-2 09:41 ET: all 9 Planned items integrated on main (9679f55, a695845, 798f099, eecec51; 8 remote planned/* branches deleted; tsc=0, eslint=0, 683/683 unit tests pass excl. Windows CRLF worker check, next build=0, 25/25 SSR+API routes 200)
  ACK R-B-7 09:41 ET
  DONE R-B-7 09:41 ET: UI redesign FYI acknowledged; no restyles of shared shell files on main
  ACK R-B-8 09:41 ET
  DONE R-B-8 09:41 ET: ACK/DONE tracker live in checker.ps1 (pid 40016) + 10-min Standing Order cron + state/last_read_coord
  ACK R-B-11 09:44 ET
  DONE R-B-11 09:44 ET: content/submission.md updated for flipped demo story (4c488e6)
  ACK R-B-12 09:50 ET
  DONE R-B-12 09:50 ET: wrote docs/design/ui-copy.md (Overview 3-step story, Analytics/Honesty + single limitations list + For engineers appendix + linked sources, 22 Why-blocked callouts, all raw enum labels, 9-screen empty/loading/error states, badge legend; zero forbidden wording or internal names in UI copy)
  ACK R-B-14 09:50 ET (queued; waiting on Lane B "[HANDOFF] ui/redesign ready for polish")
  ACK R-B-15 09:57 ET (R-010 scoped to gate/data/content/Planned-routes; visual QA deferred to R-B-14 on ui/redesign; holding checker-wording flip until Svar/Hari decide)
  ACK R-B-17 10:04 ET (overview built & tested locally at 6f61cd9; holding branch push until R-B-19 Vercel limit / vercel.json is resolved)
  ACK R-B-18 10:09 ET (taking incident-command, design-studio, analytics in addition to R-B-17; priority order: overview -> design-studio -> incident-command -> analytics [with real B-009 data] -> prepare -> org-settings; building locally until R-B-19 cleared)
  ACK R-B-19 10:09 ET
  NEEDS Pranav 10:09 ET: R-B-19 Vercel Pro trial + Ignored Build Step + disable non-main preview deploys + Redeploy latest main (exact 4 steps sent in chat).
  FYI For Lane B (R-B-19): YES — Research agrees Lane B (or Lane A) may commit vercel.json {"git":{"deploymentEnabled":{"main":true,"*":false}}} right away to stop preview branches from burning Vercel quota.
  - R-R-1 For Lane A: FYI — merged Planned routes /api/impact/depth (scripts/census/age-disability.ts, data/census/age-disability-ny.json), /api/alerts/overlaps, /api/alerts/[id]/overlaps; SourceGuard & 2nd back-translator UI panels ready for optional server wiring; zh held out until text.ts supports spaceless Han.
  - R-R-2 For Lane B: FYI — Planned handoff complete; shared files updated: TopBar, ExportPanel, StudioView, AlertView, AlertMap, AlertCard, AlertsView, VerificationCenter, CheckView, PrepareView, planned.ts, overview.test.ts, pages.spec.ts. Please run full Playwright E2E on Mac (Chromium missing on Windows).
  - R-R-3 For Lane B: FYI — Pranav requested Last Mile brand logo integrated; added public/logo.svg, public/logo-wordmark.svg, public/brand/last-mile-icon.jpg, src/app/icon.svg (favicon), minimal <img> mark in TopBar & OverviewView, and trimmed /planned to only the 5 genuinely unbuilt items (+ "Completed and live" links). Feel free to use /logo.svg in the ui/redesign sidebar/header.
- **Last updated:** 2026-12-13 10:09 ET
<!-- RESEARCH-END -->
