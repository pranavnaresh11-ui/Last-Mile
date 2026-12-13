# Test the app: judge guide

Plain-English steps for trying Last Mile. Nothing here needs code changes.

## Read this first: which URL shows what

- The public judge URL, https://lastmile-alerts.vercel.app, serves **main**. Main still has the old routes (/alerts, /alerts/[id], /alerts/[id]/studio, /check, /honesty).
- The new screens in this guide (/overview, /incidents, /translate, /analytics and the rest) exist **only on branch ui/r-b-22** until it is merged to main and deployed (`vercel --prod`, run from Svar's Mac).
- Branch deploys are off (`vercel.json` sets `deploymentEnabled` to `{main: true, "*": false}`), so pushing the branch does not create a preview. Merging to main auto-deploys, but only if app files changed.
- The branch gate is currently red (5 vitest timeouts on /api/impact*; 8 Playwright failures in pages.spec). Do not merge until check, build and Playwright are green.

Until then, run it locally (Step 0) and use `http://localhost:3000` as `<base>`. After deploy, use `https://lastmile-alerts.vercel.app`.

## Demo mode needs no keys

`NEXT_PUBLIC_DEFAULT_MODE` defaults to demo. The replay alert is `demo-ida-nyc-2021` (Hurricane Ida NYC Flash Flood Emergency, Sept 1, 2021). Without API keys:

- Precomputed drafts (data/demo/compose, Bengali and Vietnamese, in wea360, wea90, sms, radio, flyer) still load.
- Rule-based checks still run.
- Model checks show "model check unavailable (no API key)" and the status is needs_human, never passed_automated.
- Live compose returns 403 with "Live generation is turned off in this public demo."

## Steps

**Step 0, local check before any deploy.** Set `VERIFY_SIGNING_SECRET` (32+ random bytes, base64) and `NWS_USER_AGENT`. Run `pnpm build` then `pnpm start`. Leave all LLM keys unset to see what a keyless judge sees.

**Step 1.** Open `<base>/api/health`. Expect OK JSON with no errors.

**Step 2.** Open `<base>/`. It redirects to /overview: a hero, the story, and one incident card, with the rest under "More detail". The top bar badge says Demo mode. Old links keep their query string, for example `/alerts?mode=demo` goes to `/incidents?mode=demo`.

**Step 3.** Open `<base>/incidents?mode=demo`. It lists demo-ida-nyc-2021. Open it (`/incidents/demo-ida-nyc-2021?mode=demo`) to see the incident workspace: the polygon, affected tracts and language-need counts from precomputed data/demo/impact.json. No live NWS calls are needed.

**Step 4.** Open `<base>/map?incident=demo-ida-nyc-2021&mode=demo`. It shows the Intelligence Map of the warning area and who lives in it. Map tiles come from OpenFreeMap and need internet access.

**Step 5.** Open `<base>/translate/demo-ida-nyc-2021?mode=demo`, the core screen (Translation & Verification). Expect the English source, the original-warning panel collapsed, two columns, and the composer in column 1. Pick Bengali (bn), format wea360, and use the precomputed draft. Expect per-fact match rows, the verification gate result, and the banner "UNOFFICIAL DRAFT, prepared with Last Mile. Not an official alert. Verify against the National Weather Service before sharing."
- Bengali passes at 360 characters, radio and flyer, and is blocked at 90 characters and SMS because of length limits.
- Vietnamese (vi) has more rows blocked, and some rows may show "Model check could not run."
- Export stays gated: an exported pack needs a valid HMAC token, so it only works when `VERIFY_SIGNING_SECRET` is set.

**Step 6.** Open `<base>/translate/demo-ida-nyc-2021/flyer?mode=demo`. It shows the flyer built from the precomputed bn-flyer or vi-flyer draft, limited to 600 characters.

**Step 7.** Open `<base>/translate/check`, the Break-it Lab (the old /check redirects here). Paste a translation with a planted error, such as a removed negation or a wrong county. Rule checks should flag it. Model checks show skip without a checker key.

**Step 8.** Open `<base>/analytics` (it absorbs /honesty). Expect the measured B-009 numbers: Vietnamese caught 79/80 (98.8%, CI 93.3-99.8%) with 12/18 clean wrongly blocked; Bengali caught 37/37 (CI 90.6-100%) with 0/9 clean blocked. It also shows the per-language badges tested, partly_tested and untested.

**Step 9.** Open `<base>/prepare`. It shows Preparedness Mode, always labeled SIMULATION, for fast-onset alerts such as Tornado.

**Step 10.** Open `<base>/studio` (defaults to Bengali, not Spanish) and `<base>/planned`. Studio precomputed drafts open without a 403. /planned lists the unbuilt features.

**Step 11 (only with real keys).** The judge deployment needs `GEMINI_API_KEY` (writer), a checker key, and `LIVE_GENERATION=on`. The live compose button on /translate/<id> then calls Gemini to write the draft and the checker (Claude Sonnet 5.5 pinned in production, or Groq gpt-oss-120b with Claude on quota failure) to verify it. Each live compose can use up to about 10 checker calls, and `DAILY_MODEL_CALL_CAP` defaults to 300. Live is off by default, so a judge normally sees demo only.

## Known caveats for judges and deployers

- Production env vars must be set at project level in Vercel: VERIFY_SIGNING_SECRET (without it, Export breaks), NWS_USER_AGENT, NEXT_PUBLIC_DEFAULT_MODE=demo, LIVE_GENERATION, MODEL_CHECKS, DAILY_MODEL_CALL_CAP, LLM_VERIFIER_MODEL=claude:claude-sonnet-5-5, ANTHROPIC_API_KEY, GEMINI_API_KEY, and optionally GROQ_API_KEY.
- Some Vietnamese demo rows (5 of 9 in vi-wea360) show "Model check could not run." because they were precomputed on Groq under 429 rate limits. Demo rows were checked by gpt-oss-120b while live checks use Claude, so a live compose and a replayed row can disagree.
- On-site copy still says "Groq checks, Claude Sonnet 5.5 fallback", but production pins Claude (pins have no fallback).
- After any deploy, confirm logged-out access from a private window, including the API paths a judge can reach. Earlier deploys on the old project were blocked for logged-out judges by Vercel Authentication.
