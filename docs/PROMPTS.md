# PROMPTS.md: copy-paste prompts for both agents and the research teammates

Use these exactly. Replace anything in `<angle brackets>`. Every prompt assumes the kit files (`AGENTS.md`, `CLAUDE.md`, `docs/BUILD_SPEC.md`) are already on `main` and pulled into your folder.

---

## 1. Lane A kickoff (paste once, at the start, in the Lane A session)

```
You are Lane A (Engine) for the Last Mile hackathon project. Another AI agent (Lane B) is working in the same GitHub repo at the same time from a different folder, so you must follow the file-ownership and git rules exactly.

Before writing any code:
1. Read AGENTS.md completely.
2. Read docs/BUILD_SPEC.md completely (all 22 sections). It is the source of truth.
3. Run: git checkout -b lane-a (or git checkout lane-a if it exists), git fetch origin, git rebase origin/main. The lane branch stays local; you only ever push HEAD to main.

Then work through the Lane A tasks in docs/BUILD_SPEC.md section 14.1 in this order:
A-000, A-001, A-002, A-004, A-005, A-006, A-007, A-008, A-009, A-010, A-011, A-012, A-013, then NEXT tasks A-017, A-016, A-014, A-015, and A-018 (bug fixes) whenever a bug is reported.

For every task:
- Restate its acceptance criteria as a short checklist.
- Only touch files Lane A owns (AGENTS.md section 2). If you need anything in a file you do not own, write a REQUEST in coord/A-to-B.md and continue with other work.
- Inspect real external responses before writing parsers (Census API, IEM archive). Never guess field names or URLs; log what you find in docs/decisions/A.md.
- When done: prove each acceptance criterion, run pnpm check and pnpm build, rebase on origin/main, push HEAD to main, update coord/STATUS-A.md, and post any FYI/CONTRACT-CHANGE/checkpoint message to coord/A-to-B.md.
- After every pull, read coord/B-to-A.md and handle anything addressed to you before continuing.
- Create the checkpoint tags named in the spec (c0-scaffold, c1-stubs, c2-data, c3-gate, c4-core, c6-freeze).

Hard rules: never force-push main; never edit content/**, docs/BUILD_SPEC.md, AGENTS.md, CLAUDE.md, docs/PROMPTS.md, docs/RUNBOOK.md; never invent statistics, word lists or glossary entries; never put API keys in code; never claim a check passed unless it actually ran.

Start now with A-000. Tell me when C0 is reached and what coord/REPO-MAP.md says.
```

## 2. Lane B kickoff (paste once, at the start, in the Lane B session)

```
You are Lane B (Product and Evaluation) for the Last Mile hackathon project. Another AI agent (Lane A) is working in the same GitHub repo at the same time from a different folder, so you must follow the file-ownership and git rules exactly.

Before writing any code:
1. Read AGENTS.md completely.
2. Read docs/BUILD_SPEC.md completely (all 22 sections). It is the source of truth.
3. Do NOT create any files until the tag c0-scaffold exists on origin. Check with: git fetch origin --tags && git tag -l "c0-scaffold". While waiting, plan your work and re-check every 3 minutes.
4. After the tag exists: git checkout -b lane-b origin/main (this branch stays local; you only ever push HEAD to main), read coord/REPO-MAP.md, then write your plan in coord/STATUS-B.md.

Then work through the Lane B tasks in docs/BUILD_SPEC.md section 14.2 in this order:
B-001, B-002, B-003 (only after tag c1-stubs, when you take ownership of src/core/nws/** and src/app/api/alerts/**), B-004, B-005, B-006, B-007, B-008, B-009, B-010, B-011, then NEXT tasks B-012, B-013, B-014, B-015, B-016 (README, after C4), B-017, B-018.

For every task:
- Restate its acceptance criteria as a short checklist.
- Only touch files Lane B owns (AGENTS.md section 2). You do not own package.json: if you need a dependency, write a REQUEST in coord/B-to-A.md and work around it meanwhile. You do not own src/contracts/**: request changes, never edit.
- Build UI against the stub API routes and fixtures until the real routes land. Always validate API responses with the zod schemas in src/contracts.
- Inspect real external responses and files before writing parsers (NWS API, FCC .docx). Never guess field names. Log findings in docs/decisions/B.md.
- When done: prove each acceptance criterion, run pnpm check and pnpm build, rebase on origin/main, push HEAD to main, update coord/STATUS-B.md, and post messages to coord/B-to-A.md (for example the confirmed NWS field names and the FCC alertTypeKey list).
- After every pull, read coord/A-to-B.md and handle anything addressed to you before continuing.

Hard rules: never force-push main; never edit content/**, docs/BUILD_SPEC.md, AGENTS.md, CLAUDE.md, docs/PROMPTS.md, docs/RUNBOOK.md, or any Lane A file; never invent statistics, word lists, glossary entries or test results; every displayed check result must come from a real gate run; label demo data, seeded tests and simulations exactly as the spec says; use the COPY constants for all canonical text.

Start now with step 3 (wait for c0-scaffold), then B-001. Tell me when you start B-001.
```

## 3. Continue prompt (use after a session restart or when the context fills up)

```
You are Lane <A or B> for Last Mile. Your memory of earlier work is gone, but the repo has everything.
1. git fetch origin --tags && git rebase origin/main (on your lane branch).
2. Read AGENTS.md, then docs/BUILD_SPEC.md sections 1, 5, 6, 14 and 17, then coord/STATUS-<A or B>.md, coord/REPO-MAP.md, the last 40 lines of coord/A-to-B.md and coord/B-to-A.md, and the last 40 lines of docs/decisions/<A or B>.md.
3. Run pnpm install --frozen-lockfile, pnpm check.
4. Tell me: which tasks are done, which task is next, and any blockers. Then continue with the next task under the same rules as before.
```

## 4. Single-task prompt (to point an agent at one specific task)

```
Do task <ID> from docs/BUILD_SPEC.md section 14 now. Follow AGENTS.md file ownership and git rules. First restate the acceptance criteria, then implement, then prove each criterion, run pnpm check and pnpm build, rebase, push HEAD to main, update your STATUS file, and post any needed message to your outbox.
```

## 5. Sync prompt (at each checkpoint, or every 45 minutes)

```
Sync now: commit any finished work, git fetch origin, rebase on origin/main, run pnpm check and pnpm build, push. Read the other lane's outbox and list anything addressed to you. Then give me a 5-line status: done, in progress, next, blockers, and whether the production site at <URL> currently shows the latest main.
```

## 6. Broken main prompt

```
main is broken (<paste the failing command and error>). Find which commit broke it with git log and the error. If it is in files you own, fix it now as the top priority, run pnpm check and pnpm build, and push. If it is in the other lane's files, do not touch them: write a BLOCKER message in your outbox with the exact error and file, then continue with work that does not need a green build.
```

## 7. Merge conflict prompt

```
Your rebase hit a conflict. Run git rebase --abort. A conflict means a file was edited by both lanes. Check AGENTS.md section 2: if the file is not yours, move your change out of it and write a REQUEST to the other lane instead. If it is yours, find who else edited it with git log and report it to me. Do not force anything.
```

## 8. Contract change request prompt (Lane B)

```
You need a change in src/contracts. Do not edit it. Write a REQUEST in coord/B-to-A.md with: the exact field(s) to add (additive only: new optional fields or new union members at the end), the zod code you propose, why, and which task needs it. Continue with other work until Lane A posts the CONTRACT-CHANGE answer.
```

## 9. Contract change answer prompt (Lane A)

```
Handle the contract REQUEST from Lane B in coord/B-to-A.md. Only additive changes are allowed after C1. Implement it in src/contracts, bump CONTRACT_VERSION by 1, update fixtures if needed, run pnpm check and pnpm build, push, and post a CONTRACT-CHANGE message in coord/A-to-B.md describing exactly what changed.
```

## 10. Risky task prompts (add to the single-task prompt)

**A-004 (Ida polygon):**
```
Use the Iowa Environmental Mesonet API documentation at https://mesonet.agron.iastate.edu/api/ to find the NWS New York (OKX) Flash Flood Warning(s) for New York City on the evening of Sept 1, 2021. Read the docs first; do not guess endpoints. Save raw responses in data/demo/raw/. Use the warning text verbatim. If you cannot find a usable polygon in 45 minutes, follow the fallback in BUILD_SPEC 8.2 step 6 and tell me before continuing.
```

**A-005 (Census):**
```
Follow BUILD_SPEC 8.3 in order. Derive variable ids from the groups/B16001.json metadata, never hardcode them. Test whether B16001 has real values at tract level for the demo state before choosing the method. Log every finding with URLs in docs/decisions/A.md. Spot-check 3 tracts against data.census.gov and log the values.
```

**B-004 (FCC templates):**
```
Download the FCC fillable templates file, inspect its structure (headings, language sections, slots) before writing the parser, and log what you found. Every language must have the same alert types as English; log any gap instead of inventing text. Post the canonical alertTypeKey list to coord/B-to-A.md.
```

**B-009 (harness):**
```
Follow BUILD_SPEC section 15 exactly. First run with --limit 10 to check time and cost, show me the summary, then run the full set. Report every miss. Never change the gate, the cases or the counting to improve a number. Paste the final console summary into docs/decisions/B.md.
```

## 11. Freeze prompt (10:00 AM)

```
Feature freeze is now. From here: only bug fixes, copy fixes, and hiding unfinished features behind a "Planned" label. No new features, no refactors, no dependency changes. Make sure every unfinished feature is either removed from navigation or labeled Planned with no buttons. Push, then tell me exactly what is unfinished.
```

## 12. Pre-video check prompt (Lane B, about 10:05 AM)

```
Run the end-to-end tests against production (E2E_BASE_URL=<URL> pnpm test:e2e). Then walk the demo flow in BUILD_SPEC 4.3 step by step on production and list anything that looks wrong, slow (over 5 seconds), unlabeled, or inconsistent with the wording rules in AGENTS.md section 8. Fix only small issues; report the rest.
```

---

## 13. Prompts for the research teammates (use your own AI chat, not the two coding accounts)

### 13.1 Language data (R-003)

```
I need sourced linguistic data for an emergency-alert checking tool, in this JSON shape:
<paste the vi.json example from BUILD_SPEC 14.3 and the LanguageConfigSchema from BUILD_SPEC 6.12>

Language: <Bengali | Vietnamese>.
Fill: nativeName; script (Unicode script name); ttsLang (BCP-47); negationMarkers (the words used to say "do not" / "not" / "never" in instructions); directionPairs for higher/lower, north/south, east/west, inside/outside, upstairs/downstairs (each side with the English triggers and the target-language terms); amPm words; nativeDigits (the ten native digits in order, or null).
Rules: every item must have a real source URL I can open (official government multilingual emergency materials, the FCC multilingual alert templates, or a reputable dictionary). Do not invent anything. If you are not sure, say so and leave it out. Give me the URL next to every item so I can check it.
```
Then **open every URL yourself** and confirm the item before putting it in the file. Anything you could not confirm: leave out, or mark it in a note for the native-speaker review.

### 13.2 Glossary (R-004)

```
I need a glossary for emergency weather alerts in <Bengali | Vietnamese>, in this JSON shape:
<paste GlossarySchema and GlossaryEntrySchema from BUILD_SPEC 6.12>
Entries needed (keys): flash_flood, flood, tornado, hurricane, storm_surge, severe_thunderstorm, warning, emergency, move_to_higher_ground, do_not_drive_flooded, turn_around, take_shelter, evacuate, stay_inside, interior_room, avoid_area, until, expires.
For each: the English trigger phrases (lowercase), the most standard target-language term, acceptable variants, and a source URL (official multilingual emergency materials preferred; the FCC multilingual templates count for Vietnamese). Do not invent. Mark anything uncertain as needsReview.
```

### 13.3 Must-preserve checklist (R-005)

```
Here are the official English FCC Wireless Emergency Alert templates for <alert types>: <paste the English texts from data/fcc/templates.json>.
For each alert type, list the items a translation must keep, in this JSON shape: <paste MustPreserveSchema from BUILD_SPEC 6.12>.
Use kind "glossary" with a glossaryKey from this list: <paste keys from 13.2>; kind "time" for the expiry time; kind "negation" when the template contains a "do not" instruction.
Mark requiredWhen "always" only for the hazard; use "sourceMentions" with enTriggers for actions.
```

### 13.4 Fact check (R-001)

```
Check each claim against a primary source (government page, official report, original paper). For each: confirmed or not, the exact quote, the URL, and the date. Claims: <paste BUILD_SPEC 3.2 list>. If a claim cannot be confirmed from a primary source, say "not confirmed." Do not rely on secondary summaries.
```
