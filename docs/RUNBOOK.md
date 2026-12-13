# RUNBOOK.md: how the four of you run two AI agents without breaking anything

Read this once before starting. It is for the humans. The agents follow `AGENTS.md` and `docs/BUILD_SPEC.md`.

## 0. The idea in one paragraph

Two Claude accounts run two agents at the same time on the same GitHub repo. They never edit the same files: **Lane A (Engine)** owns data, checks, AI calls and most API routes; **Lane B (Product and Evaluation)** owns every page, the live alert feed, the FCC answer key and the test harness. They agree on data shapes through **contracts** (`src/contracts`) that Lane A writes in the first hour and then only adds to. They talk through **one-writer files** in `coord/`. They push small commits to `main` often, rebasing first, so `main` always builds and Vercel always deploys the latest working version. The two research teammates edit only `content/` (sourced word lists, glossaries, copy).

Why this cannot conflict: git conflicts only happen when two people change the same file. The ownership table guarantees no shared files: `package.json` belongs to A (all dependencies are installed at the start), every `coord/` file has exactly one writer, and the decision logs are split per lane.

---

## 1. What you need before starting (check now)

| Item | Who | Notes |
|---|---|---|
| Two computers, one per engineer | Engineers | **Recommended.** Each computer runs T3 Code logged into one Claude Max account. (One computer can work, see Step 4b, but it is riskier.) |
| T3 Code with Claude Fable 5.2 selected | Engineers | Each engineer opens their own lane folder as the project |
| GitHub repo access for both engineers | Team lead | Both can push to `main` |
| Vercel account linked to the GitHub repo | One engineer | Free plan is fine |
| **Anthropic API key with billing** | Team lead | **Important:** a Claude Max subscription covers coding in T3 Code, but the *app itself* calls the Anthropic API (translation drafts and the verifier), which needs a separate API key from the Anthropic Console with credits. Set a monthly spend limit (for example 20 to 30 dollars). Without a key, the app still works in demo mode, but model checks show "unavailable" and the test lab cannot run |
| Census API key (optional) | Anyone | https://api.census.gov/data/key_signup.html. Not required at low volume |
| Node.js LTS and pnpm on both computers | Engineers | `npm i -g pnpm` |

---

## 2. Step-by-step setup (about 15 minutes, start at 11:20 PM)

### Step 1: Decide lanes
- Engineer 1 runs **Lane A** (Engine). Engineer 2 runs **Lane B** (Product and Evaluation).
- Research teammate 1: R-001 (facts), R-003/R-004 for **Vietnamese**, R-005, R-006, R-009.
- Research teammate 2: R-003/R-004 for **Bengali**, R-002, R-007, R-008 (video), R-010 (judge test), R-011 (optional native reader).

### Step 2: Clean up old kit files (one engineer, 3 minutes)
If the repo already has an older build kit (old AGENTS.md, task files, `docs/SPEC.md`, master prompts):
```bash
git checkout main && git pull
mkdir -p docs/archive
git mv <old kit files and task folders> docs/archive/     # keep them, just out of the way
```
Archive **all** old task files. This spec reuses some task IDs for different work (for example the old B-012 Design Studio is gone, and B-012 is now the Break-it page), so an old task file left in the repo would mislead the agents.

### Step 3: Commit this kit (same engineer, 2 minutes)
Copy these files into the repo exactly:
```
AGENTS.md
CLAUDE.md
docs/BUILD_SPEC.md
docs/PROMPTS.md
docs/RUNBOOK.md
content/README.md
```
```bash
git add AGENTS.md CLAUDE.md docs/ content/README.md
git commit -m "Kit v3: final build spec, agent rules, prompts, runbook"
git push origin main
```
`CLAUDE.md` has the same content as `AGENTS.md` because Claude-based tools read `CLAUDE.md` automatically. If you ever change one, change both (humans only).

### Step 4: Each engineer gets their own folder

**Option A, two computers (recommended):**
```bash
# Engineer 1 (Lane A)
git clone <repo-url> lastmile-a && cd lastmile-a     # the agent creates its local lane-a branch; nobody pushes lane branches
# Engineer 2 (Lane B)
git clone <repo-url> lastmile-b && cd lastmile-b
# Lane B creates its branch after the c0-scaffold tag exists (the kickoff prompt handles this)
```

### Step 5: Local environment (each engineer)
After A-000 creates `.env.example` (around 11:55 PM):
```bash
cp .env.example .env.local
```
Fill in:
- `ANTHROPIC_API_KEY` (the Console key; both lanes need it locally: A for precompute, B for the harness)
- `VERIFY_SIGNING_SECRET`: generate with `openssl rand -base64 32` (any value locally; production uses its own)
- `NWS_USER_AGENT`: `(LastMile hackathon, <team email>)`
- `LIVE_GENERATION=on` and `MODEL_CHECKS=on` locally
Never commit `.env.local`.

### Step 6: Vercel (Lane A's engineer, at C1, around 12:20 AM)
1. Vercel → Add New Project → import the GitHub repo → framework Next.js → production branch `main`.
2. Environment variables (Production): `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`, `ANTHROPIC_VERIFIER_MODEL`, `VERIFY_SIGNING_SECRET` (new random value), `NWS_USER_AGENT`, `LIVE_GENERATION=off` (decide later), `MODEL_CHECKS=on`, `DAILY_MODEL_CALL_CAP=300`, `NEXT_PUBLIC_DEFAULT_MODE=demo`.
3. Deploy. Open `<url>/api/health`. Paste the URL into both T3 Code sessions and the team chat.
4. Anthropic Console: confirm the monthly spend limit is set.

### Step 7: Start the agents
- Lane A: open `lastmile-a` in T3 Code, select Claude Fable 5.2, paste **PROMPTS.md section 1**.
- Lane B: open `lastmile-b` in T3 Code, select Claude Fable 5.2, paste **PROMPTS.md section 2**.
- Permissions: allow the agents to run `pnpm`, `git`, `node`, `tsx`, `curl`, and file edits inside their folder. Do **not** approve `git push --force`, `git reset --hard origin/main` with unpushed work, `rm -rf` outside the repo, or any command that prints secrets. If T3 Code asks to approve each command, approve routine ones quickly; read anything involving `push`, `reset`, `rebase --skip` or deleting files.

### Step 8: Research teammates start
- Open `docs/BUILD_SPEC.md` sections 3, 6.12 and 14.3 and `docs/PROMPTS.md` section 13.
- Create files directly on GitHub (web editor → Add file) under `content/`. Commit straight to `main` with messages like `[R-003] bn language data`.
- Make sure every JSON file is valid (paste into a JSON validator before committing). Lane A's `/api/health` lists any content file that fails to load.
- Tell both engineers in chat when a content file lands.

### Step 4b: One computer instead of two (only if you must)
- Use two folders (`git worktree add ../lastmile-b -b lane-b origin/main` after the `c0-scaffold` tag) and run two T3 Code windows.
- Each window must be logged into a **different** Claude account. Whether T3 Code supports two simultaneous logins on one computer is not confirmed here; test it in 2 minutes. If it does not, use a second OS user account or a second computer.
- Run Lane A's dev server on port 3001 and Lane B's on 3000 (the agents know this).
- Never open the same folder in both windows.

---

## 4. During the night: what each engineer does

### Every 30 to 45 minutes (5 minutes)
1. Look at your agent's last message. Is it working on the right task (section 14 order)?
2. Open `coord/STATUS-A.md`, `coord/STATUS-B.md` and both outboxes on GitHub. Anything blocked?
3. Check the production URL still loads.
4. If the agent is idle or confused, paste **PROMPTS.md section 5 (sync)**, then section 4 (single task) for the next task.

### At each checkpoint (C1 12:30 AM, C2 3:10 AM, C3 5:50 AM, C4 7:30 AM): 5-minute call, both engineers
- Is the checkpoint met on production? If not, what is the smallest fix?
- Any contract REQUEST waiting?
- Are we behind? If more than 45 minutes behind, apply the cut order (spec 21.2). Move a NEXT task to the less busy lane **only** if its files can be reassigned cleanly; write the reassignment in both outboxes and both STATUS files.

### When something goes wrong

| Problem | What to do |
|---|---|
| Agent wants to edit a file it does not own | Tell it: "That file is owned by the other lane. Write a REQUEST in your outbox instead." |
| Rebase conflict | Paste PROMPTS.md section 7 |
| `main` broken | Paste PROMPTS.md section 6 |
| Agent's context is full or it starts forgetting rules | Start a new session in the same folder, paste PROMPTS.md section 3 |
| Agent is stuck on one problem for over 15 minutes | Tell it to write a BLOCKER, move to the next task, and come back later |
| Production broken after a push | In Vercel, use Instant Rollback to the previous good deployment, then fix forward |
| Anthropic budget running out | Set `LIVE_GENERATION=off` in Vercel; demo mode keeps working with precomputed results |
| Research content late | The agents continue; checks for that language show "not yet sourced." At 3:30 AM, if Bengali data is still missing, switch the demo language per spec 21.1 |

### Sleep plan
- Never both engineers asleep at once.
- Good times to sleep: Engineer A during A-005 (Census build) or A-012 (precompute); Engineer B during B-009 (harness run). Before sleeping, give your agent the single-task prompt for a long, low-risk task and tell the other engineer.

---

## 5. Freeze and submission (Sunday morning)

| Time | Action |
|---|---|
| 8:15 AM | R-010 judge test on two devices, logged out. Bugs go to the engineers |
| 10:00 AM | Paste PROMPTS.md section 11 (freeze) into both sessions. Lane A tags `c6-freeze` |
| 10:05 AM | Paste PROMPTS.md section 12 into Lane B |
| 10:15 to 11:15 AM | Record the video (spec 20.3). Fill the [numbers] from `data/metrics/verification-metrics.json`. Upload unlisted to YouTube. Check it plays in a logged-out window and is under 2:00 |
| 11:15 AM to 12:15 PM | R-009 finalizes the phrase connection and description (count characters: under 2,000), sources, AI tools declaration |
| 12:15 PM | Final incognito check: live URL, repo public with full history, video link, README |
| **12:30 PM** | **Submit** the form: https://forms.gle/ZofMSzFUTEctPZ27A |

### Submission form checklist
- [ ] Every team member's name and email
- [ ] Public GitHub repo URL (created after kickoff, full history, stays public during judging)
- [ ] Video link (unlisted YouTube, under 2:00, English narration, shows the real app)
- [ ] Connection to "After the headlines" (2 sentences max)
- [ ] Description (under 2,000 characters; numbers copied from the metrics file)
- [ ] Live link (production URL, demo mode works without login)
- [ ] Sources (from `content/SOURCES.md`)
- [ ] AI tools declaration
- [ ] Optional StarChart feedback

### Do not do after 12:30 PM
Do not push to `main` until judging ends, unless a judge-visible crash needs fixing, and then only a minimal fix with Vercel rollback ready.
