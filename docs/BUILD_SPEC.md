# Last Mile: Build Spec v3 (final)

**Status:** Final build spec for the Blind Spot Hackathon. Replaces every earlier spec, master prompt and task kit (including "Build Spec v2" and the old `docs/SPEC.md`). Where anything conflicts, this file and `AGENTS.md` win.

**Deadline:** Submission closes **Sunday Dec 13, 2026, 1:00 PM ET**. No extensions. Internal feature freeze: **10:00 AM ET**. Target submit time: **12:30 PM ET**.

**Who builds:** two AI coding agents in parallel (Lane A = Engine, Lane B = Product and Evaluation), each run by one engineer, plus two research teammates (R) who supply sourced content. File ownership rules are in `AGENTS.md` section 2. Read `AGENTS.md` first.

---

## Table of contents

1. How to use this spec
2. The product in one page
3. Verified facts, unverified claims, and required wording
4. Users and the demo flow
5. Architecture and repository layout
6. Contracts (shared types, written in full)
7. API routes
8. Data pipelines (NWS, demo snapshot, Census, FCC templates)
9. Impact engine
10. Character limits and encoding
11. The verification gate
12. Model layer and full prompts
13. Security, export, UpdateLock, cost control
14. Task list (Lane A, Lane B, Research), in build order
15. Test harness and metrics
16. UI specification
17. Timeline and checkpoints
18. Testing requirements
19. Deployment
20. Submission, video and copy drafts
21. Risks, fallbacks and the cut order
22. Sources

---

## 1. How to use this spec

- **Agents:** read sections 1 to 13 once, fully. Then work through your lane's tasks in section 14, in order. Each task lists its dependencies, the exact files you may touch, steps and acceptance criteria. Do not start a task whose dependencies are not on `main` yet; pick the next unblocked one and note it in your status file.
- **Humans:** read sections 2, 3, 4, 17, 20 and 21, plus `docs/RUNBOOK.md`. Copy-paste prompts are in `docs/PROMPTS.md`.
- **Status labels used everywhere:**
  - **NOW** = core. Must work and be deployed by checkpoint C4 (7:00 AM).
  - **NEXT** = build after C4 and before the 10:00 AM freeze, in the listed order.
  - **PLANNED** = shown in the app on the Planned page with a "Planned" label. Not built. No buttons.
  - **CUT** = not built, not shown.

---

## 2. The product in one page

**Name:** Last Mile

**One sentence:** Last Mile checks that the life-saving instruction, including every "do not," survives translation into the languages people in a warning area actually read, inside phone-alert character limits, and it publishes how often its own checks miss.

**What it does, end to end:**
1. Loads a National Weather Service (NWS) alert: live from api.weather.gov, or the labeled demo snapshot (the Sept 1, 2021 New York City Flash Flood Emergency during Hurricane Ida, if the archive has it).
2. Estimates how many people inside the warning polygon have **potential language-access needs** (speak English less than "very well," ACS Census data), which languages they speak, how many speak Spanish (phone alerts already carry Spanish), and how many speak a language that **has no FCC template** even after 2028.
3. Composes the alert in a chosen language inside the phone-alert limit (360 characters standard, 90 as the strict stress test), keeping meaning in a fixed priority order.
4. Runs a **verification gate**: rule-based checks first (no AI), then independent model checks by a separate verifier with no access to the source. Blocks anything that lost or changed the hazard, the action, a "do not," a direction, a place, a time or a number.
5. A human reviews, then exports a **relay and review pack** (checked text, English back-translation, a reviewer checklist, a verification hash, and an "UNOFFICIAL DRAFT" header). Export re-checks on the server and refuses if the alert has since been updated, cancelled or expired (UpdateLock).
6. A **test lab** measures the gate on seeded errors, using the FCC's official human translations as the answer key where they exist, and publishes catches, misses and false alarms with confidence intervals, plus a rules-only baseline.

**Why it is not an LLM wrapper:**
- The impact engine is pure geospatial math on Census data.
- Most gate checks are deterministic rules on sourced word lists.
- The translator is a plug-in (FCC template, LLM). The model that writes a translation never decides whether it is acceptable.
- Every claim about accuracy is measured against an official human answer key and published with misses.

**Positioning:** Translators already exist (NWS uses LILT's AI; commercial tools use machine translation). We found no free tool that checks whether the instruction survived, and publishes its own miss rate. Last Mile is that check. It never sends alerts; it prepares checked drafts for a human alert originator.

---

## 3. Verified facts, unverified claims, and required wording

### 3.1 Verified (checked against primary sources on Dec 12, 2026)

| Fact | Exact wording to use | Source |
|---|---|---|
| Ida deaths, New York State | "The storm caused 18 deaths in New York, and the majority of those individuals were of Asian descent and did not speak or had limited proficiency in English or Spanish." | NY Attorney General press release, March 2022 |
| Ida alerts language | "NWS alerts were sent out to New Yorkers in only English and Spanish." | NY Attorney General, 2022 |
| Ida deaths, New York City | "13 lives in New York City" (never merge with the state's 18) | NY Attorney General press release, 2025 |
| AG still pushing in 2025 | The FCC adopted the multilingual order in January 2025 and went nearly ten months without publishing it; the AG demanded action | NY Attorney General press release, 2025 |
| Phone alerts today | NWS provides cell phone alerts in English and Spanish; TV and radio alerts are usually English only | GAO-26-107680 |
| Character limits | Carriers must support alert messages up to **360 characters**. The 90-character limit applies only to network elements that cannot carry 360 | 47 CFR 10.430 (eCFR) |
| 90-character retirement proposed | In June 2026 the FCC proposed retiring the 90-character versions of WEA messages (FCC 26-38, Further Notice; comments closed Sept 29, 2026). No final rule found | FCC 26-38; DA 26-812 |
| FCC templates | 18 alert types; written templates in Arabic, Chinese (Simplified and Traditional), French, German, Haitian Creole, Hindi, Italian, Korean, Portuguese, Russian, Spanish, Tagalog, Vietnamese, plus English and ASL video; shown in the phone's default language; optional for alerting authorities; slots [SENDING AGENCY], [LOCATION], [TIME], [URL] | fcc.gov multilingual WEA page; FillableAlertTemplates file |
| FCC compliance date | Carriers must support the templates by **June 12, 2028** | FCC DA 25-1078 |
| Alerts are common | Of 8,316 WEA messages in 2022: 2,325 Tornado Warnings, 2,184 Flash Flood Warnings | Federal Register 2024-07401 |
| NWS AI translation | NWS uses LILT AI translation for some products (Spanish, Chinese, Vietnamese, Samoan, French and others), 30+ offices; posted on websites and weather radio | University of Illinois / AIES paper; NOAA |
| Fragility | NWS automated translations paused in April 2025 when the LILT contract lapsed; resumed after renewal | NBC News; Grist |
| Quality unknown | A 2026 survey of US emergency managers found they often lack insight into the quality of automated translations | ACL 2026 LT4CPR workshop paper |

### 3.2 Unverified (do NOT use in the app, video or description until a research teammate confirms with a primary source)

- 27.4 million Americans speak English less than "very well," and the per-language percentages (Vietnamese 55.6%, Khmer 50.6%, Korean 48.7%, Chinese 48.3%, Haitian Creole 44.3%).
- 1987 Saragosa, Texas and 2013 Oklahoma deaths linked to missing Spanish warnings.
- Any claim that GAO says NWS skips AI translation for phone alerts "because of character limits."
- Any claim about which languages the Ida victims spoke beyond the AG's wording.
- Whether ACS table B16001 is published at census tract level (Lane A checks this in A-005).
- NWS API field names `CMAMtext`, `CMAMlongtext`, `replacedBy`, `references` (Lane B checks on live responses in B-003).

### 3.3 Required wording

Use `AGENTS.md` section 8 everywhere. Canonical UI strings are constants in `src/contracts/copy.ts` (section 6.10). Both lanes import them; nobody retypes them.

---

## 4. Users and the demo flow

### 4.1 Users

- **Primary:** a county emergency manager or a community organization that relays warnings to immigrant communities (SMS lists, WhatsApp/WeChat groups, community radio).
- **Operational split** (say this in the app and the video, it answers "a tornado gives minutes"): fast-onset alerts (tornado) are prepared **before** the event in Preparedness Mode; longer-fuse alerts (flash flood, hurricane, storm surge) use the live compose-and-check flow.

### 4.2 Demo language

- The FCC template languages include Vietnamese, Korean and Chinese, and flash flood warning is one of the 18 templates. A Vietnamese flash flood demo invites "a template already exists."
- **Rule:** the main demo language must be a language **outside** the 13 FCC template languages with a large limited-English population inside the demo polygon, chosen from the built Census data (task R-002, using A-006 output).
- **Default candidate: Bengali (`bn`)** for the NYC Ida polygon. Confirm from data. Other candidates if the demo area changes: Nepali group, Urdu, Punjabi, Hmong, Khmer, Somali/Amharic group, Persian, Gujarati.
- **Second language: Vietnamese (`vi`)**, because it has the FCC human answer key for the test lab.

### 4.3 The demo flow (must be flawless; this is what the video shows)

1. Open the app (no login). Overview shows the DEMO DATA badge and a button "Open the Hurricane Ida replay."
2. Alert page: the real Sept 1, 2021 NYC Flash Flood Emergency polygon on the map, tracts shaded. Impact panel: estimated people with potential language-access needs, Spanish shown as "currently carried by phone alerts," the gap, and the template-gap stat ("X% of this gap speaks a language with no FCC template, even after 2028"). Languages ranked with flags.
3. Pick Bengali, format 360. Generate (precomputed in demo mode). Character budget bar and phone preview show it fits.
4. Verification Center: every rule row green, model rows green, back-translation shown side by side. Status: "Passed automated checks."
5. Switch to "Naive vs. verified": a seeded test removes the "do not." The gate blocks it with the reason "The source says DO NOT drive into flooded roads; this text has no negation." Switch format to 90: the phone preview shows where text would be cut off.
6. Export: reviewer approves, the relay and review pack appears with the UNOFFICIAL DRAFT header. Toggle "Simulate NWS cancellation" (labeled SIMULATED): export is blocked by UpdateLock.
7. Honesty Center: "Caught X of Y seeded errors (95% CI a to b), missed Z, false alarms W," per language, rules-only vs. full gate, the miss list, and the per-language support badges.

---

## 5. Architecture and repository layout

### 5.1 Stack (fixed; do not change)

- Next.js (latest stable, App Router), React, TypeScript strict, pnpm.
- Tailwind CSS (whatever version `create-next-app` installs) and shadcn/ui.
- zod for all schemas. TanStack Query for client fetching. Zustand for client state.
- MapLibre GL JS for maps (free OpenStreetMap-based style; see 16.6). Turf.js for geometry. Recharts for charts.
- Anthropic TypeScript SDK, server-side only.
- Vitest for unit tests. Playwright for end-to-end tests. `tsx` to run TypeScript scripts. `mapshaper` (dev dependency) to convert and simplify shapefiles. `mammoth` (dev dependency) to read the FCC .docx.
- Deployed on Vercel from `main`.
- **No database.** No auth. No Redis. Verification state travels in server-signed tokens (section 13). Records are downloaded as JSON.

### 5.2 Repository layout

If the repo is empty or only has docs, Lane A creates exactly this layout in A-000. If a working Next.js app already exists, Lane A keeps it and writes the real paths to `coord/REPO-MAP.md` (see A-000).

```
/
├─ AGENTS.md                 humans only
├─ CLAUDE.md                 humans only (same content as AGENTS.md)
├─ README.md                 A creates, B owns from C4
├─ package.json              A
├─ pnpm-lock.yaml            A
├─ next.config.ts            A
├─ tsconfig.json             A
├─ eslint.config.mjs         A
├─ vitest.config.ts          A
├─ playwright.config.ts      A
├─ components.json           A (shadcn config)
├─ .env.example              A
├─ .gitignore                A
├─ coord/
│  ├─ REPO-MAP.md            A
│  ├─ STATUS-A.md            A
│  ├─ STATUS-B.md            B
│  ├─ A-to-B.md              A
│  └─ B-to-A.md              B
├─ docs/
│  ├─ BUILD_SPEC.md          humans only
│  ├─ PROMPTS.md             humans only
│  ├─ RUNBOOK.md             humans only
│  ├─ archive/               humans only (old kit files)
│  └─ decisions/
│     ├─ A.md                A
│     └─ B.md                B
├─ content/                  R only (agents read)
│  ├─ languages/<code>.json
│  ├─ glossary/<code>.json
│  ├─ must-preserve.json
│  ├─ copy/*.md
│  ├─ facts.md
│  ├─ human-review/<code>.json   (optional, R-011)
│  └─ SOURCES.md
├─ data/
│  ├─ census/                A (generated)
│  ├─ demo/                  A (generated)
│  ├─ fcc/                   B (generated)
│  ├─ harness/               B (generated; cache/ is gitignored)
│  └─ metrics/               B (generated)
├─ scripts/
│  ├─ census/                A
│  ├─ demo/                  A
│  ├─ nws/                   B
│  ├─ fcc/                   B
│  └─ harness/               B
├─ src/
│  ├─ contracts/             A (shared; additive changes only after C1)
│  │  ├─ version.ts
│  │  ├─ common.ts
│  │  ├─ alerts.ts
│  │  ├─ impact.ts
│  │  ├─ languages.ts
│  │  ├─ facts.ts
│  │  ├─ gate.ts
│  │  ├─ compose.ts
│  │  ├─ export.ts
│  │  ├─ metrics.ts
│  │  ├─ content.ts
│  │  ├─ copy.ts
│  │  ├─ api.ts
│  │  ├─ index.ts
│  │  └─ fixtures/*.json
│  ├─ core/
│  │  ├─ limits/             A (isomorphic: no Node APIs, B imports it in the browser)
│  │  ├─ nws/                B (live NWS feed)
│  │  ├─ currency/           A (UpdateLock)
│  │  ├─ geo/                A
│  │  ├─ gate/               A
│  │  ├─ llm/                A (server only)
│  │  ├─ languages/          A (content loader; isomorphic read of JSON)
│  │  ├─ glossary/           A
│  │  ├─ security/           A (server only)
│  │  ├─ util/               A
│  │  ├─ fcc/                B
│  │  ├─ harness/            B (corruption functions are isomorphic)
│  │  └─ metrics/            B
│  ├─ app/
│  │  ├─ api/**              A (except api/alerts/** = B after C1)
│  │  └─ (everything else)   B
│  ├─ components/**          B
│  ├─ features/**            B
│  ├─ lib/client/**          B
│  ├─ hooks/**               B
│  └─ stores/**              B
├─ public/**                 B
└─ tests/
   ├─ core/**                A
   ├─ harness/**             B
   ├─ ui/**                  B
   └─ e2e/**                 B
```

### 5.3 Module boundaries (who may import what)

- `src/contracts/**` imports only `zod`. Everyone may import it.
- `src/core/limits/**`, `src/core/harness/corrupt*.ts`, `src/core/metrics/**`, `src/core/fcc/fill.ts` must be **isomorphic** (no `fs`, no `crypto` from Node, no env). The browser imports them.
- `src/core/llm/**`, `src/core/security/**`, `src/core/geo/load*.ts`, anything reading files or env: **server only**. Add `import "server-only";` at the top of these files.
- UI code (`src/app` pages, `src/components`, `src/features`) never imports server-only modules. It talks to the server only through `/api/*` via `src/lib/client/**`.
- Scripts (`scripts/**`) may import anything in `src/core/**` and `src/contracts/**`.

### 5.4 Cross-lane code dependencies (exact functions)

| Consumer | Imports from | Function(s) | Provided by task |
|---|---|---|---|
| B (Studio preview, budget bar) | `src/core/limits` | `countText`, `getFormatLimit`, `truncateToLimit`, `detectEncoding`, `smsSegments` | A-002 |
| B (harness runner) | `src/core/gate` | `runGate`, `runRuleChecks`, `extractSourceFacts` | A-008, A-010 |
| B (harness runner) | `src/core/llm` | `createLlmClientFromEnv` | A-009 |
| B (harness corruptions) | `src/core/languages` | `getLanguageConfig`, `getGlossary`, `getMustPreserve` | A-007 |
| A (FCC translator) | `src/core/fcc` | `loadFccTemplates`, `fillTemplate`, `findTemplate` | B-004 |
| A (demo precompute naive example, optional) | `src/core/harness` | `applyCorruption` | B-007 |
| B (alerts routes, demo branch) | `data/demo/alert.json` | read the file, validate with `AlertDetailSchema` | A-004 |
| B (alerts routes, `impactAvailable`) | `data/census/meta.json` | read the file | A-005 |
| A (compose, UpdateLock) | `/api/alerts/[id]` data via `src/core/nws` | `getAlertDetail(id, mode)` (server function exported by B-003 so A's routes do not re-fetch through HTTP) | B-003 |

Signatures for every one of these are fixed in sections 10, 11, 12, 15 and B-004. Do not change a signature without a CONTRACT-CHANGE message.

## 6. Contracts (shared types, written in full)

Lane A creates these files **exactly** as written in task A-001 (fix only genuine syntax errors, and log any fix in `docs/decisions/A.md`). After checkpoint C1, changes are additive only (AGENTS.md section 5).

### 6.1 `src/contracts/version.ts`

```ts
export const CONTRACT_VERSION = 1 as const;
```

### 6.2 `src/contracts/common.ts`

```ts
import { z } from "zod";

export const DataModeSchema = z.enum(["live", "demo", "stale", "offline", "simulation"]);
export type DataMode = z.infer<typeof DataModeSchema>;

export const ApiErrorSchema = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
});
export type ApiError = z.infer<typeof ApiErrorSchema>;

/** A Census-style estimate. moe is the ACS 90% margin of error (or a combined approximation). */
export const EstimateSchema = z.object({
  estimate: z.number().nonnegative(),
  moe: z.number().nonnegative(),
  low: z.number().nonnegative(),
  high: z.number().nonnegative(),
});
export type Estimate = z.infer<typeof EstimateSchema>;

export const GeometrySchema = z.object({
  type: z.enum(["Polygon", "MultiPolygon"]),
  coordinates: z.array(z.unknown()),
});
export type Geometry = z.infer<typeof GeometrySchema>;

export const FeatureCollectionSchema = z.object({
  type: z.literal("FeatureCollection"),
  features: z.array(
    z.object({
      type: z.literal("Feature"),
      geometry: GeometrySchema,
      properties: z.record(z.string(), z.unknown()),
    }),
  ),
});
export type FeatureCollection = z.infer<typeof FeatureCollectionSchema>;
```

### 6.3 `src/contracts/alerts.ts`

```ts
import { z } from "zod";
import { DataModeSchema, GeometrySchema } from "./common";

export const MessageTypeSchema = z.enum(["Alert", "Update", "Cancel"]);

export const AlertSummarySchema = z.object({
  id: z.string(),                         // NWS alert id, or "demo-ida-nyc-2021" style id for snapshots
  version: z.string(),                    // properties.sent (ISO). Used by UpdateLock and signing
  event: z.string(),                      // NWS event name, e.g. "Flash Flood Warning"
  alertTypeKey: z.string().nullable(),    // key of one of the FCC's 18 template types, else null
  isEmergencyTag: z.boolean(),            // true for Flash Flood Emergency / Tornado Emergency tags
  headline: z.string().nullable(),
  severity: z.string(),
  urgency: z.string(),
  certainty: z.string(),
  areaDesc: z.string(),
  senderName: z.string(),
  messageType: MessageTypeSchema,
  sent: z.string(),
  effective: z.string().nullable(),
  expires: z.string().nullable(),
  geometrySource: z.enum(["polygon", "zones", "none"]),
  impactAvailable: z.enum(["tract", "county", "none"]),
  dataMode: DataModeSchema,
});
export type AlertSummary = z.infer<typeof AlertSummarySchema>;

export const AlertsResponseSchema = z.object({
  contractVersion: z.number(),
  dataMode: DataModeSchema,
  fetchedAt: z.string(),
  stale: z.boolean(),
  alerts: z.array(AlertSummarySchema),
  warnings: z.array(z.string()),
});
export type AlertsResponse = z.infer<typeof AlertsResponseSchema>;

export const SourceTextSchema = z.object({
  weaShort: z.string().nullable(),        // NWS short WEA text if present (90-char style)
  weaLong: z.string().nullable(),         // NWS long WEA text if present (360-char style)
  headline: z.string().nullable(),
  description: z.string().nullable(),
  instruction: z.string().nullable(),
  /** The single English text the gate treats as the source for composing. */
  composeSource: z.string(),
});

export const AlertDetailSchema = AlertSummarySchema.extend({
  geometry: GeometrySchema.nullable(),
  sourceText: SourceTextSchema,
  sourceTextOrigin: z.enum(["CMAMlongtext", "CMAMtext", "headline+instruction", "demo"]),
  references: z.array(z.string()),
  replacedBy: z.string().nullable(),
  sourceUrl: z.string(),
  demoNote: z.string().nullable(),        // non-null only for DEMO DATA snapshots: where it came from
});
export type AlertDetail = z.infer<typeof AlertDetailSchema>;

export const AlertDetailResponseSchema = z.object({
  contractVersion: z.number(),
  alert: AlertDetailSchema,
  warnings: z.array(z.string()),
});
export type AlertDetailResponse = z.infer<typeof AlertDetailResponseSchema>;

export const AlertCurrencySchema = z.object({
  alertId: z.string(),
  status: z.enum(["current", "updated", "cancelled", "expired", "unknown", "demo", "simulated_cancelled", "simulated_updated"]),
  checkedAt: z.string(),
  reason: z.string(),
  replacedBy: z.string().nullable(),
});
export type AlertCurrency = z.infer<typeof AlertCurrencySchema>;
```

### 6.4 `src/contracts/impact.ts`

```ts
import { z } from "zod";
import { DataModeSchema, EstimateSchema, FeatureCollectionSchema, GeometrySchema } from "./common";

export const LanguageEstimateSchema = z.object({
  code: z.string(),                        // "bn", "vi", "zh", ... or a group key like "grp_other_indo_european"
  name: z.string(),                        // display name, e.g. "Bengali"
  censusLabel: z.string(),                 // exact ACS label
  isGroup: z.boolean(),                    // true for Census catch-all groups
  estimate: EstimateSchema,                // people 5+ who speak English less than "very well"
  coveredByCurrentPhoneAlerts: z.boolean(),// true only for Spanish
  fccTemplateLanguage: z.boolean(),
  supportedByLastMile: z.boolean(),        // a language config exists in content/languages
  splitMethod: z.enum(["direct", "county_share_split"]),
});
export type LanguageEstimate = z.infer<typeof LanguageEstimateSchema>;

export const ImpactRequestSchema = z
  .object({
    alertId: z.string().optional(),
    geometry: GeometrySchema.optional(),
    mode: DataModeSchema,
  })
  .refine((v) => Boolean(v.alertId) !== Boolean(v.geometry), {
    message: "Provide exactly one of alertId or geometry",
  });
export type ImpactRequest = z.infer<typeof ImpactRequestSchema>;

export const ImpactResultSchema = z.object({
  contractVersion: z.number(),
  mode: DataModeSchema,
  level: z.enum(["tract", "county", "none"]),
  unitsIntersected: z.number().int().nonnegative(),
  polygonAreaKm2: z.number().nonnegative(),
  totals: z.object({
    population5plus: EstimateSchema,
    lepAll: EstimateSchema,
    lepSpanish: EstimateSchema,
    lepOtherThanSpanish: EstimateSchema,
    lepNoFccTemplate: EstimateSchema,
  }),
  /** lepNoFccTemplate / lepOtherThanSpanish, null if the denominator is 0 */
  templateGapShare: z.number().min(0).max(1).nullable(),
  households: z
    .object({
      limitedEnglishHouseholds: EstimateSchema,
      totalHouseholds: EstimateSchema,
      table: z.literal("B16002"),
      note: z.string(),
    })
    .nullable(),
  languages: z.array(LanguageEstimateSchema), // sorted by estimate desc; English excluded
  tableUsed: z.enum(["B16001", "C16001", "C16001+B16001_county_split"]),
  dataVintage: z.string(),                   // e.g. "ACS 2020-2024 5-year"
  disclaimer: z.string(),
  warnings: z.array(z.string()),
});
export type ImpactResult = z.infer<typeof ImpactResultSchema>;

/** Intersecting Census units for the map. properties: geoid, name, fraction, lepShare, lepOtherThanSpanish */
export const ImpactUnitsResponseSchema = z.object({
  contractVersion: z.number(),
  level: z.enum(["tract", "county", "none"]),
  units: FeatureCollectionSchema,
});
export type ImpactUnitsResponse = z.infer<typeof ImpactUnitsResponseSchema>;

export const GapSummarySchema = z.object({
  contractVersion: z.number(),
  computedAt: z.string(),
  activeAlertsConsidered: z.number().int(),
  alertsWithImpact: z.number().int(),
  lepOtherThanSpanish: EstimateSchema,
  lepNoFccTemplate: EstimateSchema,
  level: z.enum(["tract", "county", "mixed", "none"]),
  note: z.string(),
});
export type GapSummary = z.infer<typeof GapSummarySchema>;
```

### 6.5 `src/contracts/languages.ts`

```ts
import { z } from "zod";

export const LanguageInfoSchema = z.object({
  code: z.string(),
  name: z.string(),
  nativeName: z.string(),
  script: z.string(),                       // Unicode script name, e.g. "Bengali", "Latin", "Han"
  fccTemplateLanguage: z.boolean(),
  hasFccAnswerKey: z.boolean(),
  negationMarkers: z.object({ count: z.number().int(), sourced: z.number().int() }),
  directionPairs: z.object({ count: z.number().int(), sourced: z.number().int() }),
  glossary: z.object({ total: z.number().int(), sourced: z.number().int(), needsReview: z.number().int() }),
  ttsLang: z.string().nullable(),           // BCP-47 tag for speechSynthesis, e.g. "bn-BD"
});
export type LanguageInfo = z.infer<typeof LanguageInfoSchema>;

export const LanguagesResponseSchema = z.object({
  contractVersion: z.number(),
  languages: z.array(LanguageInfoSchema),
});
export type LanguagesResponse = z.infer<typeof LanguagesResponseSchema>;

/** Support badge computed by Lane B (section 15.6) */
export const SupportLevelSchema = z.enum(["tested", "partly_tested", "untested"]);
export type SupportLevel = z.infer<typeof SupportLevelSchema>;
```

### 6.6 `src/contracts/facts.ts`

```ts
import { z } from "zod";

export const ActionSchema = z.object({
  verb: z.string(),                // base form, lowercase English, e.g. "move", "drive"
  object: z.string().nullable(),   // e.g. "higher ground", "flooded roads"
  negated: z.boolean(),            // true for prohibitions: "do not drive", "never enter", "avoid"
});
export type Action = z.infer<typeof ActionSchema>;

export const AlertFactsSchema = z.object({
  hazard: z.string(),              // short English noun phrase, e.g. "flash flood"
  locations: z.array(z.string()),  // place names as written in the source
  actions: z.array(ActionSchema),
  directions: z.array(z.string()), // e.g. "higher ground", "north", "inside"
  times: z.array(z.string()),      // as written, e.g. "until 11:45 PM EDT"
  numbers: z.array(z.string()),    // every digit-bearing token, e.g. "2", "11:45"
});
export type AlertFacts = z.infer<typeof AlertFactsSchema>;
```

### 6.7 `src/contracts/gate.ts`

```ts
import { z } from "zod";
import { AlertFactsSchema } from "./facts";

export const FormatSchema = z.enum(["wea360", "wea90", "sms", "radio", "flyer"]);
export type Format = z.infer<typeof FormatSchema>;

export const CheckIdSchema = z.enum([
  "source_has_instruction",
  "char_limit",
  "encoding",
  "script",
  "numbers",
  "times",
  "location",
  "negation_marker",
  "polarity",
  "hazard_term",
  "must_preserve",
  "glossary",
  "back_translation",
  "fact_protective_action",
  "fact_negation",
  "fact_direction",
  "fact_location",
  "fact_hazard",
  "fact_time",
  "fact_numbers",
  "no_added_instruction",
  "alert_current",
]);
export type CheckId = z.infer<typeof CheckIdSchema>;

export const CheckLayerSchema = z.enum(["source", "rule", "model", "export"]);
export type CheckLayer = z.infer<typeof CheckLayerSchema>;

export const CheckStatusSchema = z.enum(["pass", "fail", "warn", "skip"]);
export type CheckStatus = z.infer<typeof CheckStatusSchema>;

export const CheckResultSchema = z.object({
  id: CheckIdSchema,
  layer: CheckLayerSchema,
  status: CheckStatusSchema,
  label: z.string(),              // short human name, e.g. "Negation kept"
  reason: z.string(),             // plain-language explanation, always present
  detail: z.record(z.string(), z.unknown()).optional(),
});
export type CheckResult = z.infer<typeof CheckResultSchema>;

export const GateStatusSchema = z.enum(["passed_automated", "failed", "needs_human"]);
export type GateStatus = z.infer<typeof GateStatusSchema>;

export const CharCountSchema = z.object({
  graphemes: z.number().int(),     // user-perceived characters (Intl.Segmenter)
  codeUnits: z.number().int(),     // UTF-16 code units
  words: z.number().int(),
  encoding: z.enum(["GSM7", "UCS2"]),
  smsSegments: z.number().int().nullable(),
  limit: z.number().int().nullable(),
  unit: z.enum(["characters", "seconds", "segments"]),
  measured: z.number(),            // value compared against limit, in `unit`
  overBy: z.number(),              // max(0, measured - limit)
});
export type CharCount = z.infer<typeof CharCountSchema>;

export const GateResultSchema = z.object({
  contractVersion: z.number(),
  status: GateStatusSchema,
  rulesOnlyStatus: GateStatusSchema,     // status computed from source + rule layers only (for ablation)
  checks: z.array(CheckResultSchema),
  candidateText: z.string(),
  textHash: z.string(),                  // sha256 hex of candidateText (NFC normalized)
  languageCode: z.string(),
  format: FormatSchema,
  alertId: z.string().nullable(),
  alertVersion: z.string().nullable(),
  sourceFacts: AlertFactsSchema.nullable(),
  backTranslation: z.string().nullable(),
  backFacts: AlertFactsSchema.nullable(),
  charCount: CharCountSchema,
  modelIds: z.object({
    generator: z.string().nullable(),
    verifier: z.string().nullable(),
    extractor: z.string().nullable(),
  }),
  token: z.string().nullable(),          // server-signed; non-null only when status is passed_automated
  checkedAt: z.string(),
  cached: z.boolean(),
  precomputed: z.boolean(),              // true when served from data/demo precomputed results
});
export type GateResult = z.infer<typeof GateResultSchema>;
```

### 6.8 `src/contracts/compose.ts`

```ts
import { z } from "zod";
import { DataModeSchema } from "./common";
import { FormatSchema, GateResultSchema, GateStatusSchema } from "./gate";

export const TranslatorSchema = z.enum(["fcc_template", "llm"]);
export type Translator = z.infer<typeof TranslatorSchema>;

export const PriorityItemSchema = z.enum([
  "protective_action", "hazard", "location", "direction", "negation", "timing", "context",
]);

export const TrimReportSchema = z.object({
  kept: z.array(PriorityItemSchema),
  dropped: z.array(PriorityItemSchema),
  note: z.string(),
});
export type TrimReport = z.infer<typeof TrimReportSchema>;

export const ComposeRequestSchema = z
  .object({
    alertId: z.string().optional(),
    sourceText: z.string().min(1).max(4000).optional(), // for Preparedness Mode and the Break-it page
    mode: DataModeSchema,
    languageCode: z.string(),
    format: FormatSchema,
    translator: TranslatorSchema,
  })
  .refine((v) => Boolean(v.alertId) !== Boolean(v.sourceText), {
    message: "Provide exactly one of alertId or sourceText",
  });
export type ComposeRequest = z.infer<typeof ComposeRequestSchema>;

export const ComposeAttemptSchema = z.object({
  attempt: z.number().int(),
  candidateText: z.string(),
  gate: GateResultSchema,
  feedbackGiven: z.array(z.string()),   // the failed-check reasons fed into this attempt
});

export const ComposeResultSchema = z.object({
  contractVersion: z.number(),
  translator: TranslatorSchema,
  status: GateStatusSchema,
  attempts: z.array(ComposeAttemptSchema),
  final: GateResultSchema,
  trimReport: TrimReportSchema.nullable(),
  note: z.string().nullable(),          // e.g. "Precomputed on 2026-12-13 with <models>" or "cannot fit"
});
export type ComposeResult = z.infer<typeof ComposeResultSchema>;

export const VerifyRequestSchema = z
  .object({
    alertId: z.string().nullable(),
    sourceText: z.string().min(1).max(4000).nullable(),
    mode: DataModeSchema,
    languageCode: z.string(),
    format: FormatSchema,
    candidateText: z.string().min(1).max(2000),
    runModelChecks: z.boolean().default(true),
  })
  .refine((v) => Boolean(v.alertId) !== Boolean(v.sourceText), {
    message: "Provide exactly one of alertId or sourceText",
  });
export type VerifyRequest = z.infer<typeof VerifyRequestSchema>;
```

### 6.9 `src/contracts/export.ts`

```ts
import { z } from "zod";
import { AlertCurrencySchema } from "./alerts";
import { CheckResultSchema, FormatSchema, GateStatusSchema } from "./gate";

export const ReviewerSchema = z.object({
  decision: z.enum(["approved", "rejected"]),
  note: z.string().max(500),
});

export const ExportRequestSchema = z.object({
  candidateText: z.string().min(1).max(2000),
  token: z.string(),
  channel: FormatSchema,
  reviewer: ReviewerSchema,
  demoSimulation: z.enum(["none", "cancelled", "updated"]).default("none"),
});
export type ExportRequest = z.infer<typeof ExportRequestSchema>;

export const VerificationRecordSchema = z.object({
  recordVersion: z.literal(1),
  tool: z.literal("Last Mile"),
  contractVersion: z.number(),
  alertId: z.string().nullable(),
  alertVersion: z.string().nullable(),
  languageCode: z.string(),
  channel: FormatSchema,
  text: z.string(),
  textHash: z.string(),
  gateStatus: GateStatusSchema,
  checks: z.array(CheckResultSchema),
  modelIds: z.object({
    generator: z.string().nullable(),
    verifier: z.string().nullable(),
    extractor: z.string().nullable(),
  }),
  checkedAt: z.string(),
  exportedAt: z.string(),
  reviewer: ReviewerSchema,
  currency: AlertCurrencySchema,
  limitations: z.array(z.string()),
});
export type VerificationRecord = z.infer<typeof VerificationRecordSchema>;

export const ExportResultSchema = z.object({
  contractVersion: z.number(),
  ok: z.boolean(),
  blockedReason: z.string().nullable(),
  currency: AlertCurrencySchema,
  header: z.string(),
  body: z.string(),                 // header + text + back-translation + checklist, ready to copy
  record: VerificationRecordSchema.nullable(),
});
export type ExportResult = z.infer<typeof ExportResultSchema>;
```

### 6.10 `src/contracts/copy.ts`

```ts
/** Canonical UI and export strings. Both lanes import these. Do not retype them elsewhere. */
export const COPY = {
  productName: "Last Mile",
  tagline:
    "Checks that the life-saving instruction survives translation, inside phone-alert limits, and publishes how often its own checks miss.",
  exportHeader:
    "UNOFFICIAL DRAFT, prepared with Last Mile. Not an official alert. Verify against the National Weather Service before sharing.",
  statusLabels: {
    passed_automated: "Passed automated checks",
    failed: "Failed: export blocked",
    needs_human: "Needs human review",
  },
  impactDisclaimer:
    "Estimated population with potential language-access needs (speak English less than \"very well\"), from American Community Survey data. Estimates use area-weighted interpolation and assume people are spread evenly within each Census area. Ranges are 90% margins of error.",
  charLimitNote:
    "Phone alerts allow up to 360 characters. Some older network parts only carry 90 characters, and the FCC has proposed retiring that limit. We test both.",
  neverSends:
    "Last Mile never sends or transmits alerts. It prepares checked drafts for a human alert originator.",
  seededLabel: "Seeded test: this error was planted on purpose to show the check working.",
  simulatedLabel: "SIMULATED for demonstration. No real NWS message was changed.",
  limitations: [
    "Not a replacement for certified translators or official alert systems.",
    "Machine translation in lower-resource languages can be unreliable.",
    "Fluent text can hide subtle errors, and the checks can miss them. We publish our misses.",
    "Our catch rate is measured on seeded errors in real alerts, not on naturally occurring mistranslations.",
    "Population figures are estimates from Census data with margins of error.",
    "Census data measures spoken English ability, not reading ability.",
    "The generator and the verifier come from the same AI vendor, so they may share blind spots.",
    "United States alerts only.",
    "Passing automated checks is not a guarantee of safety.",
  ],
  reviewerChecklist: [
    "Does the message name the same hazard?",
    "Does it still tell people what to do?",
    "Does every \"do NOT\" from the original still say do NOT?",
    "Are the places, directions and times the same?",
    "Is there anything added that the original did not say?",
  ],
} as const;
```

### 6.11 `src/contracts/metrics.ts`

```ts
import { z } from "zod";

export const CorruptionTypeSchema = z.enum([
  "remove_negation",
  "reverse_direction",
  "change_location",
  "change_time",
  "change_number",
  "remove_action",
  "change_hazard",
  "wrong_hazard_transplant",
]);
export type CorruptionType = z.infer<typeof CorruptionTypeSchema>;

/** k successes out of n, with a Wilson 95% interval. rate/ci are null when n = 0. */
export const RateSchema = z.object({
  k: z.number().int().nonnegative(),
  n: z.number().int().nonnegative(),
  rate: z.number().min(0).max(1).nullable(),
  ciLow: z.number().min(0).max(1).nullable(),
  ciHigh: z.number().min(0).max(1).nullable(),
});
export type Rate = z.infer<typeof RateSchema>;

export const GatePairSchema = z.object({ fullGate: RateSchema, rulesOnly: RateSchema });

export const MissSchema = z.object({
  caseId: z.string(),
  type: CorruptionTypeSchema.or(z.literal("clean_false_alarm")),
  text: z.string(),
  note: z.string(),
});

export const LanguageMetricsSchema = z.object({
  languageCode: z.string(),
  answerKey: z.enum(["fcc_human", "human_reviewed", "model_passed_unreviewed"]),
  corrupted: z.object({
    overall: GatePairSchema,                                      // k = caught (not passed_automated)
    byType: z.record(z.string(), GatePairSchema.extend({ notApplicable: z.number().int() })),
  }),
  clean: z.object({
    n: z.number().int(),
    falseAlarms: GatePairSchema,                                  // k = clean cases NOT passed_automated
  }),
  needsHumanCount: z.number().int(),
  misses: z.array(MissSchema),
});
export type LanguageMetrics = z.infer<typeof LanguageMetricsSchema>;

export const HarnessMetricsSchema = z.object({
  metricsVersion: z.literal(1),
  placeholder: z.boolean(),        // true only for the fixture; UI shows "Not yet measured"
  runAt: z.string(),
  gitSha: z.string(),
  modelIds: z.object({ generator: z.string().nullable(), verifier: z.string().nullable() }),
  languages: z.array(LanguageMetricsSchema),
  method: z.string(),
  limitations: z.array(z.string()),
});
export type HarnessMetrics = z.infer<typeof HarnessMetricsSchema>;
```

### 6.12 `src/contracts/content.ts` (schemas for the human-sourced files in `content/`)

```ts
import { z } from "zod";

/** Every item needs a source: a URL, the FCC template file, or a native-speaker review recorded in content/human-review. */
const Source = z.string().url().or(z.string().regex(/^(FCC template|Native speaker review)/));

export const LanguageConfigSchema = z.object({
  code: z.string(),
  name: z.string(),
  nativeName: z.string(),
  script: z.string(),                 // Unicode script name used in \p{Script=...}, e.g. "Bengali"
  ttsLang: z.string().nullable(),
  fccTemplateLanguage: z.boolean(),
  negationMarkers: z.array(z.object({ text: z.string(), note: z.string().optional(), source: Source })),
  directionPairs: z.array(
    z.object({
      id: z.string(),                 // e.g. "higher_lower"
      a: z.object({ en: z.array(z.string()), target: z.array(z.string()) }),
      b: z.object({ en: z.array(z.string()), target: z.array(z.string()) }),
      source: Source,
    }),
  ),
  amPm: z
    .object({ am: z.array(z.string()), pm: z.array(z.string()), source: Source })
    .nullable(),
  nativeDigits: z.string().nullable(),  // the ten native digits 0-9 in order, e.g. Bengali digits; null if Western only
  notes: z.string().optional(),
});
export type LanguageConfig = z.infer<typeof LanguageConfigSchema>;

export const GlossaryEntrySchema = z.object({
  key: z.string(),                    // e.g. "flash_flood", "do_not_drive_flooded"
  category: z.enum(["hazard", "action", "direction", "time", "other"]),
  en: z.array(z.string()),            // English triggers, lowercase
  target: z.string(),                 // approved target-language term
  variants: z.array(z.string()),      // other acceptable renderings
  source: Source,
  status: z.enum(["sourced", "needsReview"]),
});
export const GlossarySchema = z.object({ code: z.string(), entries: z.array(GlossaryEntrySchema) });
export type Glossary = z.infer<typeof GlossarySchema>;

export const MustPreserveItemSchema = z.object({
  itemId: z.string(),
  kind: z.enum(["glossary", "time", "negation"]),
  glossaryKey: z.string().optional(),       // for kind = glossary
  requiredWhen: z.enum(["always", "sourceMentions"]),
  enTriggers: z.array(z.string()).optional(), // for sourceMentions: lowercase English phrases
});
export const MustPreserveSchema = z.object({
  source: z.string(),
  alertTypes: z.record(z.string(), z.array(MustPreserveItemSchema)),
});
export type MustPreserve = z.infer<typeof MustPreserveSchema>;

export const HumanReviewSchema = z.object({
  code: z.string(),
  reviewerNote: z.string(),                 // no names or personal data
  items: z.array(z.object({ caseId: z.string(), text: z.string(), verdict: z.enum(["correct", "incorrect", "unsure"]), note: z.string() })),
});
```

### 6.13 `src/contracts/api.ts`

```ts
import { z } from "zod";

/** Route paths. Both lanes import these instead of typing strings. */
export const API = {
  alerts: "/api/alerts",                         // GET ?mode=live|demo
  alert: (id: string) => `/api/alerts/${encodeURIComponent(id)}`, // GET ?mode=
  alertStatus: (id: string) => `/api/alert-status/${encodeURIComponent(id)}`, // GET ?simulate=none|cancelled|updated
  impact: "/api/impact",                         // POST ImpactRequest -> ImpactResult
  impactUnits: "/api/impact/units",              // POST ImpactRequest -> ImpactUnitsResponse
  gapSummary: "/api/gap-summary",                // GET -> GapSummary (NEXT)
  languages: "/api/languages",                   // GET -> LanguagesResponse
  compose: "/api/compose",                       // POST ComposeRequest -> ComposeResult
  verify: "/api/verify",                         // POST VerifyRequest -> GateResult
  export: "/api/export",                         // POST ExportRequest -> ExportResult
  health: "/api/health",                         // GET -> HealthResponse
} as const;

export const HealthResponseSchema = z.object({
  contractVersion: z.number(),
  buildSha: z.string(),
  modelChecksAvailable: z.boolean(),
  liveGenerationEnabled: z.boolean(),
  budget: z.object({ modelCallsRemainingToday: z.number().nullable() }),
  dataVintage: z.string().nullable(),
  demoAlertId: z.string().nullable(),
  stubs: z.boolean(),                            // true while routes still return fixtures
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;
```

### 6.14 `src/contracts/index.ts`

Re-export everything: `export * from "./version"; export * from "./common"; ...` for every file above.

### 6.15 Fixtures (`src/contracts/fixtures/`)

Lane A writes these in A-001 so Lane B can build every screen before real data exists. Every fixture must parse with its schema (a unit test checks this). Every fixture uses `dataMode: "demo"` and includes the warning string `"STUB: fixture data"` where the schema has a `warnings` array.

| File | Schema | Content guidance |
|---|---|---|
| `alerts.json` | AlertsResponse | 3 alerts: one Flash Flood Warning with polygon, one Tornado Warning with polygon, one Flood Advisory with `geometrySource: "zones"` |
| `alert-detail.json` | AlertDetailResponse | The flash flood alert with a simple polygon over Queens, NY, and realistic but clearly fake text: "STUB TEXT: Flash Flood Warning for Queens County until 11:45 PM EDT. Move to higher ground now. Do not drive through flooded roads." |
| `impact.json` | ImpactResult | Plausible round numbers, `tableUsed: "B16001"`, 6 languages including es (covered), bn (no template), zh (template), vi (template). Warning "STUB: fixture data" |
| `impact-units.json` | ImpactUnitsResponse | 3 small square tracts with properties |
| `languages.json` | LanguagesResponse | bn and vi with zero counts |
| `compose-pass.json` | ComposeResult | 1 attempt, status passed_automated, all checks pass, token "STUB-TOKEN" |
| `verify-fail.json` | GateResult | status failed, negation_marker fail with reason |
| `export-ok.json` | ExportResult | ok true, header from COPY.exportHeader |
| `metrics.json` | HarnessMetrics | `placeholder: true`, languages empty |
| `health.json` | HealthResponse | `stubs: true` |

---

## 7. API routes

All routes: `export const runtime = "nodejs"; export const dynamic = "force-dynamic";` Model-calling routes also: `export const maxDuration = 60;`. Every response is validated with its zod schema before sending (a failed validation returns 500 with `ApiError`). Errors use `ApiErrorSchema` with codes: `bad_request`, `not_found`, `upstream_unavailable`, `budget_exhausted`, `rate_limited`, `internal`.

During the stub phase (A-001 until each route's real task), a route returns its fixture and `health.stubs = true`.

| Route | Method | Request | Response | Real implementation task |
|---|---|---|---|---|
| `/api/alerts?mode=live\|demo` | GET | query | AlertsResponse | B-003 (Lane B owns this route after C1; demo data file from A-004) |
| `/api/alerts/[id]?mode=` | GET | path | AlertDetailResponse | B-003 (same) |
| `/api/alert-status/[id]?simulate=` | GET | path, query | AlertCurrency | A-011 |
| `/api/impact` | POST | ImpactRequest | ImpactResult | A-006 |
| `/api/impact/units` | POST | ImpactRequest | ImpactUnitsResponse | A-006 |
| `/api/gap-summary` | GET | none | GapSummary | A-014 (NEXT) |
| `/api/languages` | GET | none | LanguagesResponse | A-007 |
| `/api/compose` | POST | ComposeRequest | ComposeResult | A-010 |
| `/api/verify` | POST | VerifyRequest | GateResult | A-010 |
| `/api/export` | POST | ExportRequest | ExportResult | A-011 |
| `/api/health` | GET | none | HealthResponse | A-001, A-013 |

**Behavior notes:**
- `mode=demo` (or any alert id starting with `demo-`) always serves from `data/demo/` and never calls NWS.
- `/api/compose` in demo mode for the demo alert returns the **precomputed** ComposeResult from `data/demo/compose/<lang>-<format>.json` if it exists, after re-running the rule checks on the stored text (cheap) and re-signing the token with a fresh timestamp. `precomputed: true`. If no precomputed file exists and live generation is enabled, it composes live.
- `/api/verify` always runs source and rule checks. It runs model checks only if `runModelChecks` is true, an API key is set, and the budget allows; otherwise each model check is `skip` with reason "Model checks unavailable right now (no key or daily budget reached). Only rule checks ran." and the status becomes `needs_human` (never `passed_automated` without model checks).
- `/api/impact` for an alert with `impactAvailable: "none"` returns `level: "none"`, zero estimates and a warning "Impact estimate not available for this area yet."
- Mode `simulation` is accepted by `/api/impact`, `/api/compose` and `/api/verify`. `/api/export` refuses anything whose token was issued in simulation mode, with `blockedReason: "Simulation drafts cannot be exported."`

## 8. Data pipelines

### 8.1 NWS live alerts (Lane B, B-003)

- Endpoint: `https://api.weather.gov/alerts/active?status=actual` (add `&area=XX` filters only for debugging).
- Every request sends `User-Agent: (LastMile hackathon, <NWS_CONTACT_EMAIL>)` and `Accept: application/geo+json`. The value comes from env `NWS_USER_AGENT`.
- Server cache: keep the last good response in memory for 60 seconds. Timeout 8 seconds. Retry twice with backoff (500 ms, 1500 ms). If NWS fails and a cached copy exists, return it with `stale: true` and `dataMode: "stale"` if older than 10 minutes. If nothing is cached, return `dataMode: "offline"`, empty alerts and a warning; the UI then offers the demo.
- **Before writing the parser, fetch one real response, save it to `scripts/nws/sample-active.json` (trimmed to 10 alerts) and inspect it.** Record actual field names in `docs/decisions/B.md` and tell Lane A the names of `messageType`, `references` and `replacedBy` through `coord/B-to-A.md` (A needs them for UpdateLock), especially: where the short and long WEA texts live (expected `properties.parameters.CMAMtext` and `CMAMlongtext`, arrays of strings), `messageType`, `references`, `replacedBy`, `parameters.flashFloodDamageThreat`, `parameters.tornadoDamageThreat`, `parameters.WEAHandling`.
- `composeSource` (the English text we translate) is chosen in this order: `CMAMlongtext`, then `CMAMtext`, then `headline + " " + instruction`, then `headline + " " + first 300 characters of description`. Record which in `sourceTextOrigin`.
- **Geometry:** if `geometry` is a Polygon or MultiPolygon, use it (`geometrySource: "polygon"`). If null, fetch each URL in `properties.affectedZones` (parallel, max 8 at once, 5 s timeout each), keep valid Polygon/MultiPolygon geometries, union them with Turf (`geometrySource: "zones"`). If none succeed, `geometry: null`, `geometrySource: "none"`. Never drop an alert. Cache zone geometries in memory by URL.
- **Alert type mapping** (`src/core/nws/alertTypes.ts`): map NWS `event` names to FCC template keys. Start with: `Tornado Warning` → `tornado_warning` (or `tornado_emergency` if `tornadoDamageThreat` is "CATASTROPHIC"), `Flash Flood Warning` → `flash_flood_warning` (or `flash_flood_emergency` if `flashFloodDamageThreat` is "CATASTROPHIC"), `Severe Thunderstorm Warning` → `severe_thunderstorm`, `Snow Squall Warning` → `snow_squall`, `Dust Storm Warning` → `dust_storm`, `Hurricane Warning` → `hurricane`, `Storm Surge Warning` → `storm_surge`, `Extreme Wind Warning` → `extreme_wind`, `Tsunami Warning` → `tsunami_warning`. Everything else → `null`. After B-004 lands, align these keys with the keys in `data/fcc/templates.json` (B owns both the FCC key names and this mapping, so the two stay consistent).
- `impactAvailable`: read `data/census/meta.json` (Lane A, A-005). `"tract"` if the geometry's bounding box overlaps a state listed there with tract data; else `"county"` if `meta.json` says the county fallback exists (A-014); else `"none"`.
- Sort alerts: WEA types first, then by severity (Extreme, Severe, Moderate, Minor, Unknown), then most recent.

### 8.2 Demo snapshot: Hurricane Ida NYC replay (Lane A, A-004)

Goal: one real historical alert with its real polygon and real text, stored in `data/demo/`, labeled DEMO DATA, with `demoNote` describing exactly where it came from.

1. Target: the NWS New York, NY office (WFO OKX) Flash Flood Warning(s) for New York City issued the evening of Sept 1, 2021, specifically the one with the Flash Flood Emergency wording, if present.
2. Source: the Iowa Environmental Mesonet (IEM) archive of NWS warnings, which keeps historical polygons and text. Find the documented API on `https://mesonet.agron.iastate.edu/api/` (VTEC event and product text services). **Do not guess endpoint URLs.** Read the IEM API docs, find the event, download its GeoJSON polygon and raw product text, and save both raw responses under `data/demo/raw/`.
3. Build `data/demo/alert.json` as an `AlertDetail` with `id: "demo-ida-nyc-2021"`, `dataMode: "demo"`, `sourceTextOrigin: "demo"`, `composeSource` = the warning's headline sentence plus its call-to-action sentences (verbatim from the product text; do not rewrite), and `demoNote` = "Archived NWS warning from Sept 1, 2021 (Hurricane Ida remnants), retrieved from the Iowa Environmental Mesonet on <date>. Shown as a historical replay."
4. Record the IEM URLs used and retrieval date in `docs/decisions/A.md`.
5. Record the list of states the polygon touches (expected NY only; possibly NJ). A-005 builds Census data for every state touched.
6. **Fallback** if IEM has no usable polygon for this event within 45 minutes: pick another archived flood warning with a polygon over an area with a large non-FCC-language limited-English population (candidates: Queens or Brooklyn NY flash flood warnings in other years; Minneapolis/St. Paul MN for Hmong and Somali; Lowell MA or Long Beach CA for Khmer). Tell R through `coord/A-to-B.md` (R reads it too) so the video script changes. Never fabricate a polygon.

### 8.3 Census language data (Lane A, A-005)

**Goal:** compact GeoJSON of census tracts for the demo state(s) with, per tract, the population 5+ and, per language, the estimate and margin of error of people who speak English less than "very well."

**Decision tree (do it in this order and log every finding):**
1. Find the latest ACS 5-year vintage on the Census API (`https://api.census.gov/data.json` or try `/data/2025/acs/acs5` then `/data/2024/acs/acs5`). Record it as `dataVintage`, e.g. "ACS 2020-2024 5-year."
2. Read the group metadata: `https://api.census.gov/data/<year>/acs/acs5/groups/B16001.json`. Do not hardcode variable ids; derive them from labels. For each language row you need the variable whose label ends with `Speak English less than "very well"`.
3. Try B16001 at tract level for the demo state, for example `https://api.census.gov/data/<year>/acs/acs5?get=NAME,group(B16001)&for=tract:*&in=state:36&in=county:*` (add `&key=<CENSUS_API_KEY>` if a key is set; requests usually work without a key at low volume).
   - **If it returns real values:** use B16001 directly (`tableUsed: "B16001"`, `splitMethod: "direct"`).
   - **If tract-level B16001 is unavailable or all null:** use C16001 at tract level (broad groups) plus B16001 at county level. For each county, compute each detailed language's share of its C16001 group, and split each tract's group estimate by its county's shares (`tableUsed: "C16001+B16001_county_split"`, `splitMethod: "county_share_split"` for split rows). Split MOE approximation: group MOE × share. Log it as an approximation and show it in `warnings`.
4. Geometry: Census cartographic boundary tract file for the same year and state (`https://www2.census.gov/geo/tiger/GENZ<year>/shp/cb_<year>_<state>_tract_500k.zip`; if that year is missing, use the nearest year with matching tract GEOIDs and log it). Convert and simplify with mapshaper: keep shapes, simplify around 10%, precision 0.00001, output GeoJSON.
5. Join by `GEOID`. Each feature's properties: `geoid`, `name`, `areaM2` (precomputed with `turf.area`), `pop5` `[est, moe]`, `lep` = `{ <code>: [est, moe] }` for every language row (codes from 8.3.1), plus `lepAll` `[est, moe]` (sum of all less-than-very-well rows; MOE root-sum-square; or the table's own total line if one exists, logged).
6. Output `data/census/tracts-<stateFips>.geojson` (target under 15 MB per state; if larger, simplify more and log) and `data/census/meta.json` with vintage, table used, state list, language code map and build date.
7. **Households (NEXT, A-015):** ACS B16002 (household language by household limited English speaking status) at tract level, same join, stored as `hh: { total: [est, moe], limited: [est, moe] }`. B16002 only has broad language groups, so it is reported as a total, never per language.
8. **County fallback nationwide (NEXT, A-014):** B16001 (or C16001) for `for=county:*` all states plus `cb_<year>_us_county_20m`, simplified, stored as `data/census/counties-us.geojson`.

#### 8.3.1 Language codes

Map ACS labels to codes in `src/core/geo/languageCodes.ts`. Use ISO 639-1 where one exists, else ISO 639-3, else a group key prefixed `grp_`. Examples (verify against the real labels): Spanish → `es`; French (incl. Cajun) → `fr`; Haitian → `ht`; Italian → `it`; Portuguese → `pt`; German → `de`; Russian → `ru`; Polish → `pl`; Greek → `el`; Persian (incl. Farsi, Dari) → `fa`; Gujarati → `gu`; Hindi → `hi`; Urdu → `ur`; Punjabi → `pa`; Bengali → `bn`; Nepali, Marathi, or other Indic languages → `grp_nepali_marathi_other_indic`; Telugu → `te`; Tamil → `ta`; Chinese (incl. Mandarin, Cantonese) → `zh`; Japanese → `ja`; Korean → `ko`; Hmong → `hmn`; Vietnamese → `vi`; Khmer → `km`; Tagalog (incl. Filipino) → `tl`; Arabic → `ar`; Hebrew → `he`; Amharic, Somali, or other Afro-Asiatic languages → `grp_amharic_somali_other_afroasiatic`; Yoruba, Twi, Igbo, or other languages of Western Africa → `grp_west_african`; any label containing "Other" → `grp_<slug>`.

FCC template languages (flag `fccTemplateLanguage: true`): `ar`, `zh`, `fr`, `de`, `ht`, `hi`, `it`, `ko`, `pt`, `ru`, `es`, `tl`, `vi`. Note: when C16001 groups French with Haitian and Cajun, mark that group `fccTemplateLanguage: true` and log it.

### 8.4 FCC multilingual templates (Lane B, B-004)

- Download the official fillable templates file: `https://www.fcc.gov/sites/default/files/FillableAlertTemplates-WEA-MultilingualOrder.docx` (a PDF version also exists at the same path with `.pdf`). Save the original to `data/fcc/raw/`.
- Parse with `mammoth` (raw text) or by unzipping and reading `word/document.xml`. Inspect the structure first; templates are grouped by language with alert-type headings.
- Output `data/fcc/templates.json`: an array of `{ alertTypeKey, fccTitle, language, text, slots }` where `language` is one of `en, es, zh-Hans, zh-Hant, tl, vi, ar, fr, ko, ru, ht, de, hi, pt, it` (log the exact language list found), `slots` lists the bracketed slots present (`SENDING AGENCY`, `LOCATION`, `TIME`, `URL`), and `alertTypeKey` is a stable snake_case key from the English title (for example `flash_flood_emergency`, `flash_flood_warning`, `tornado_warning`). These keys are the canonical alert type keys; tell Lane A in `coord/B-to-A.md` once they exist.
- Validate: every language has the same set of alert types as English (log any gaps); every template text is non-empty; slot sets match across languages for the same alert type (log differences).
- Also output `data/fcc/summary.json`: alert types, languages, counts, the English template lengths in graphemes (this answers "are the templates longer than 90 characters?"), and the retrieval date.

---

## 9. Impact engine (Lane A, A-006)

File: `src/core/geo/impact.ts` (pure function) plus `src/core/geo/loadTracts.ts` (server-only file loader).

```ts
export function computeImpact(
  polygon: Geometry,               // Polygon or MultiPolygon in WGS84
  units: TractFeature[],           // loaded from data/census
  opts: { languageConfigs: Set<string>; level: "tract" | "county"; dataVintage: string; tableUsed: ImpactResult["tableUsed"]; mode: DataMode },
): ImpactResult
```

Algorithm:
1. Compute the polygon's bbox. Prefilter units whose bbox intersects it.
2. For each candidate unit: `inter = turf.intersect(featureCollection([polygonFeature, unitFeature]))`. If null, skip. `fraction = turf.area(inter) / unit.areaM2`, clamped to [0, 1]. Turf computes areas on a sphere, which is accurate enough for an area ratio; log this choice (it replaces the earlier EPSG:5070 plan and avoids a projection dependency).
3. For each language code: `est += fraction * unitEst`; `moeSq += (fraction * unitMoe)^2`.
4. Totals: `lepAll`, `lepSpanish` (= `es`), `lepOtherThanSpanish` (= lepAll minus Spanish estimate; MOE = sqrt(moeAll² + moeEs²), an approximation, logged), `lepNoFccTemplate` (sum over languages with `fccTemplateLanguage: false`, root-sum-square MOE), `population5plus`.
5. Every Estimate: `moe = sqrt(moeSq)`, `low = max(0, est - moe)`, `high = est + moe`. Round estimates to whole people at output time only.
6. `templateGapShare = lepNoFccTemplate / lepOtherThanSpanish` (null if 0).
7. `languages`: every non-English row with estimate > 0, sorted descending; `coveredByCurrentPhoneAlerts = code === "es"`; `supportedByLastMile` = a config file exists in `content/languages/`.
8. `warnings`: include "Small counts under 100 are shown as ranges." whenever any language estimate is under 100, plus any split-method warning, plus "Polygon extends beyond the available Census data." when part of the polygon lies outside loaded units (compare the summed intersected area to the polygon area; warn if under 95%).
9. `disclaimer = COPY.impactDisclaimer`.

Units endpoint: same intersection, returning each intersected unit's simplified geometry with properties `geoid`, `name`, `fraction`, `lepShare` (lepAll / pop5), `lepOtherThanSpanish` (allocated).

**Mandatory unit tests (`tests/core/impact.test.ts`):** a polygon that fully covers one tract returns that tract's numbers (within 0.5%); a polygon covering about half returns about half (within 5%); Spanish never appears in `lepOtherThanSpanish`; `lepNoFccTemplate` excludes every FCC language; an empty intersection returns zeros and `level` unchanged; MOE combination matches a hand-computed example.

---

## 10. Character limits and encoding (Lane A, A-002)

Files: `src/core/limits/*.ts`. **Isomorphic** (the browser imports them). Pure functions only.

```ts
export const FORMAT_LIMITS: Record<Format, { limit: number | null; unit: "characters" | "seconds" | "segments"; note: string }> = {
  wea360: { limit: 360, unit: "characters", note: "Standard phone-alert maximum (47 CFR 10.430)." },
  wea90:  { limit: 90,  unit: "characters", note: "Legacy limit on network parts that cannot carry 360. The FCC has proposed retiring it. Used here as a stress test." },
  sms:    { limit: 2,   unit: "segments",   note: "Our choice: at most 2 SMS segments (GSM-7: 160 per single segment, 153 per segment when split; UCS-2: 70 single, 67 split)." },
  radio:  { limit: 30,  unit: "seconds",    note: "Our choice: about 30 seconds read aloud (estimated)." },
  flyer:  { limit: 600, unit: "characters", note: "Our choice: short enough for a one-page flyer in large type." },
};

export function countText(text: string, format: Format, opts?: { wordsPerSecond?: number; charsPerSecond?: number }): CharCount;
export function getFormatLimit(format: Format): (typeof FORMAT_LIMITS)[Format];
export function detectEncoding(text: string): "GSM7" | "UCS2";
export function smsSegments(text: string): number;
export function truncateToLimit(text: string, format: Format): { kept: string; cut: string; cutIndexGrapheme: number | null };
export function graphemes(text: string): string[];
```

Rules:
- Normalize to NFC before counting.
- `graphemes` uses `Intl.Segmenter(undefined, { granularity: "grapheme" })`.
- WEA limits compare **graphemes** against the limit. Also report `codeUnits`. Log in decisions: "47 CFR 10.430 states a maximum of 360 characters of alphanumeric text; how carriers count non-Latin characters is not specified in the text we read; we count user-perceived characters and also show UTF-16 code units."
- `detectEncoding`: GSM-7 if every character is in the GSM 03.38 basic set or extension table; otherwise UCS-2. Extension-table characters count 2 toward SMS length.
- `smsSegments`: GSM-7: length ≤ 160 → 1, else ceil(length / 153). UCS-2: UTF-16 code units ≤ 70 → 1, else ceil(units / 67).
- Radio seconds: if the text contains spaces between words, `words / 2.5`; for scripts without spaces (Han, Japanese, Thai, Khmer, Lao, Myanmar), `graphemes / 4`. Both are labeled estimates.
- `truncateToLimit` returns what a phone would cut at the limit (grapheme boundary). For `sms`, cut at the end of the allowed segments.
- `overBy = max(0, measured - limit)`.

**Mandatory unit tests:** ASCII 360 exact passes and 361 fails; a Vietnamese string with combining diacritics counts graphemes correctly; a Bengali string with conjuncts counts graphemes correctly (use Intl.Segmenter output as truth); emoji counts as one grapheme; GSM-7 detection for plain English; UCS-2 for Vietnamese, Bengali, Chinese; SMS segment math at the boundaries 160/161 and 70/71; `truncateToLimit` never splits a grapheme.

---

## 11. The verification gate (Lane A, A-008 to A-010)

### 11.1 Public functions (`src/core/gate/index.ts`)

```ts
export interface ContentBundle {
  language: LanguageConfig | null;      // null if the language has no config yet
  glossary: Glossary | null;
  mustPreserve: MustPreserve | null;
}

export interface GateInput {
  candidateText: string;
  languageCode: string;
  format: Format;
  source: { text: string; facts: AlertFacts | null; alertTypeKey: string | null };
  alertId: string | null;
  alertVersion: string | null;
  runModelChecks: boolean;
  generatorModelId: string | null;      // recorded only
}

export interface GateDeps {
  llm: LlmClient | null;                // null = model checks skipped
  content: ContentBundle;
  now: () => Date;
}

export async function extractSourceFacts(sourceText: string, llm: LlmClient | null): Promise<AlertFacts | null>;
export function runSourceChecks(input: GateInput): CheckResult[];
export function runRuleChecks(input: GateInput, content: ContentBundle): CheckResult[];
export async function runModelChecks(input: GateInput, deps: GateDeps): Promise<{ checks: CheckResult[]; backTranslation: string | null; backFacts: AlertFacts | null }>;
export function decideStatus(checks: CheckResult[]): GateStatus;
export async function runGate(input: GateInput, deps: GateDeps): Promise<Omit<GateResult, "token" | "cached" | "precomputed">>;
export function hashText(text: string): string; // sha256 hex of NFC text, implemented with @noble/hashes (isomorphic, so the browser computes the same hash)
```

`runGate` order: source checks → rule checks → model checks (only if `runModelChecks && deps.llm` and source facts exist). Rule checks never stop early; every row is reported so the UI and the harness see all reasons.

### 11.2 Source checks (layer `source`)

| Id | Rule | Status |
|---|---|---|
| `source_has_instruction` | Source facts contain at least one action. If facts are unavailable (no model), fall back to a regex for imperative cues in English (`move|go|seek|take|stay|turn|avoid|do not|don't|evacuate|shelter|leave|get`). | `fail` → overall `needs_human` with reason "This alert states no protective action. Last Mile will not invent one." |

### 11.3 Rule checks (layer `rule`, deterministic, no AI)

Before any comparison: NFC-normalize, lowercase where the script has case, collapse whitespace, and convert native digits to Western digits using `language.nativeDigits` (also always convert Arabic-Indic and Persian digits).

| Id | Label | Rule | Fail reason template |
|---|---|---|---|
| `char_limit` | Fits the limit | `countText(candidate, format).overBy === 0` | "This text is {measured} {unit}; the limit for {format label} is {limit}. A phone would cut off: \"{cut}\"." |
| `encoding` | Safe characters | Fail on control characters, zero-width characters (U+200B to U+200D except where the script needs U+200C/U+200D, log the exception for Bengali/Indic), U+FFFD, or unpaired surrogates. Warn (not fail) when UCS-2 is required, with the note that UCS-2 lowers SMS capacity. | "Contains a hidden or broken character at position {i}." |
| `script` | Right writing system | At least 60% of letters (excluding Latin-script tokens that also appear in the source, such as place names, URLs, agency names) must match `\p{Script=<language.script>}`. For Persian (`fa`): fail if Arabic-only letters ي (U+064A) or ك (U+0643) appear where Persian ی (U+06CC) or ک (U+06A9) are expected. Skip if no language config. | "Most of this text is not in {script} script." |
| `numbers` | Numbers match | Every digit token in the source facts' `numbers` (or regex `\d+(:\d{2})?` on the source if no facts) appears in the candidate after digit normalization. | "The number {n} from the original is missing or changed." |
| `times` | Times match | For each source time: the hour and minutes must appear (after normalization, accepting either 12-hour or 24-hour form, e.g. 11:45 or 23:45). If the source has AM/PM and the language config has `amPm`, the matching marker (or the 24-hour form) must appear. If `amPm` is null, warn "AM/PM words not yet sourced for this language." | "The time {t} is missing or changed." |
| `location` | Places kept | Each source location must appear verbatim (case-insensitive) in Latin script. The composer prompt requires keeping place names in their original Latin spelling. If missing, fail. | "The place \"{loc}\" from the original is missing." |
| `negation_marker` | "Do not" kept | Count negated actions in source facts (or English cues `do not|don't|never|avoid|stay away` if no facts). If at least 1, the candidate must contain at least that many matches of any `negationMarkers[].text` (non-overlapping). Skip with reason "Negation words not yet sourced for this language" if the config has none. | "The original says DO NOT {verb} {object}; this text has {found} negation word(s) and needs {required}." |
| `polarity` | Directions not flipped | For each `directionPairs` entry: if the source contains an `a.en` term and not a `b.en` term, the candidate must contain an `a.target` term and must not contain a `b.target` term; and the reverse. Skip pairs not mentioned in the source. | "The original says \"{aEn}\" but this text says the opposite (\"{bTarget}\")." |
| `hazard_term` | Hazard named | If a glossary entry with `category: "hazard"` has an `en` trigger in the source, the candidate must contain its `target` or a variant. Skip if no sourced hazard entry matches. | "The hazard \"{en}\" is not named ({target} expected)." |
| `must_preserve` | Required items kept | For the source's `alertTypeKey` in `content/must-preserve.json`: each applicable item (always, or source contains an `enTriggers` phrase) must be present: `glossary` items via the glossary entry, `time` items via the `times` check result, `negation` items via the `negation_marker` check result. Skip items whose glossary entry is missing or `needsReview` (listed in detail). | "Required for {alert type}: {itemId} is missing." |
| `glossary` | Approved terms | For every sourced glossary entry (not `needsReview`) whose `en` trigger appears in the source, the candidate contains `target` or a variant. Report counts. | "Expected the approved term \"{target}\" for \"{en}\"." |

### 11.4 Model checks (layer `model`, separate verifier, no access to the source)

1. `back_translation`: the verifier model receives **only** the candidate text and the language name (prompt 12.4). It returns an English back-translation and the extracted facts of that back-translation. Status `pass` if it returned valid output; `fail` if it reports that the text is not in the stated language or is unreadable; `skip` if unavailable.
2. Deterministic comparisons on the two fact records (no model):
   - `fact_negation`: number of negated actions in back facts ≥ number in source facts, and if source has ≥ 1, back has ≥ 1. Fail reason: "In the back-translation, the instruction \"{verb} {object}\" is no longer negated."
   - `fact_numbers`: set of normalized source numbers ⊆ set of back-translation numbers.
   - `fact_time`: normalized times match (same rule as 11.3 `times`, but on the English back-translation).
3. Comparator call (prompt 12.5): the verifier model, in a **fresh** context, receives only the two fact records (no texts) and returns, for `fact_protective_action`, `fact_direction`, `fact_location`, `fact_hazard` and `no_added_instruction`, a `match` boolean and a reason. Lenient on wording, strict on meaning.

If any model call fails twice, every remaining model check is `skip` with reason "Model check could not run." and the overall status cannot be `passed_automated`.

### 11.5 Status decision (`decideStatus`)

1. If `source_has_instruction` failed → `needs_human`.
2. Else if any check has status `fail` → `failed`.
3. Else if any `model` layer check is `skip` → `needs_human` (only rules ran).
4. Else if any check has status `warn` and its id is in `["script", "times"]` → `needs_human`.
5. Else → `passed_automated`.

`rulesOnlyStatus` = the same function applied to source and rule checks only, treating "no model checks" as acceptable (rule 3 is skipped). It is used only for the ablation metric and never shown as the real status.

### 11.6 Must-fail cases (mandatory unit tests in `tests/core/gate.test.ts`)

Use a Vietnamese fixture language config built from the FCC Vietnamese templates in the test itself (test-only data, clearly marked) or mocked configs. Source: "Flash Flood Warning for Queens County until 11:45 PM EDT. Move to higher ground now. Do not drive through flooded roads."
1. The candidate drops the negation (equivalent of "Drive through flooded roads") → `negation_marker` fails → `failed`.
2. "Move to higher ground" becomes "lower ground" → `polarity` fails.
3. "Evacuate north" becomes "south" (separate source) → `polarity` fails.
4. "Queens County" replaced by "Kings County" → `location` fails.
5. "11:45 PM" changed to "10:45 PM" → `times` fails.
6. A 361-character candidate for `wea360` → `char_limit` fails.
7. A source with no instruction → `needs_human`.
8. With `llm: null`, a perfect candidate → `needs_human` (never `passed_automated`).
9. Model comparator returns `no_added_instruction: false` (mocked) → `failed`.

---

## 12. Model layer and full prompts (Lane A, A-009)

### 12.1 Client

`src/core/llm/client.ts` (server-only):

```ts
export interface LlmClient {
  generatorModel: string;
  verifierModel: string;
  /** Forced tool call that returns JSON matching the zod schema. Retries once on invalid output. */
  callJson<T>(args: { model: string; system: string; user: string; schema: z.ZodType<T>; toolName: string; temperature: number; maxTokens: number }): Promise<T>;
}
export function createLlmClientFromEnv(): LlmClient | null; // null if ANTHROPIC_API_KEY is missing
```

- Use the Anthropic SDK `messages.create` with one tool whose `input_schema` is the JSON Schema of the zod schema (use `z.toJSONSchema` if available in the installed zod version, else hand-write the JSON schema next to the zod schema and test they agree) and `tool_choice: { type: "tool", name }`.
- Models from env: `ANTHROPIC_MODEL` (generator, default `claude-sonnet-5-5`), `ANTHROPIC_VERIFIER_MODEL` (verifier and extractor, default `claude-opus-5-5`; must be set to a different model id than the generator when possible, and the UI shows both ids).
- Temperatures: extraction 0, back-translation 0, comparator 0, composer 0.2.
- Timeouts: 25 s per call. One retry on network error or invalid JSON (append the zod error to the user message on retry).
- Every call goes through the budget guard (section 13.4) and the cache (13.5).
- Never log prompts containing secrets; never include the API key in errors.

### 12.2 Prompt: source fact extraction (extractor = verifier model)

System:
```
You extract structured facts from an official United States National Weather Service alert written in English.
Rules:
- Use only information stated in the alert. Never add, infer or improve anything.
- hazard: a short English noun phrase naming the main hazard, using the alert's own words (for example "flash flood", "tornado").
- locations: every place name exactly as written (counties, boroughs, cities, neighborhoods, rivers, roads). Maximum 8. Do not translate or expand them.
- actions: every instruction to the public. verb = the main English verb in base form, lowercase. object = what the verb applies to, or null.
  negated = true when the alert tells people NOT to do something ("do not", "don't", "never", "must not", "avoid", "stay away from", "stay off"). For "avoid X" and "stay away from X" use verb "go" with object X and negated true.
  Slogans like "Turn around, don't drown" produce two actions: {turn, around, false} and {drive, into flood water, true}.
- directions: words that tell people which way or where to move ("higher ground", "north", "inside", "upstairs", "interior room").
- times: every time or date phrase exactly as written ("until 11:45 PM EDT").
- numbers: every token that contains a digit, exactly as written.
Return only the tool call.
```
User:
```
ALERT TEXT:
"""
{sourceText}
"""
```
Schema: `AlertFactsSchema`. Cache by sha256(sourceText + prompt version). Store `extractor` model id.

### 12.3 Prompt: composer (generator model)

System:
```
You write emergency alert messages in {languageName} ({languageCode}) for people who do not read English well. A separate system will check your work strictly. Your job is to keep the life-saving meaning exactly, inside a hard length limit.

Hard rules:
1. Keep meaning in this priority order. If space runs out, drop from the bottom first:
   protective action > hazard > location > direction > negation > timing > context.
   Exception: a negation ("do not") is never dropped while its action is kept. Drop the whole action instead.
2. Never add an instruction, warning, place or time that is not in the source.
3. Keep every place name in its original Latin spelling exactly as in the source (you may add a transliteration in parentheses only if space allows).
4. Write every number and time with the same digits as the source (Western digits 0-9), and keep AM/PM meaning.
5. Use the approved glossary terms below exactly when their English trigger appears in the source.
6. Write natural, plain {languageName} that an adult with limited formal education understands. Short sentences. No English words except place names, agency names and URLs.
7. Length limit: at most {limit} {unit} ({formatLabel}). Count carefully. Shorter is better.
8. If the protective action and its hazard cannot both fit, return cannot_fit = true and explain why in reason.

Approved glossary terms (English -> {languageName}):
{glossaryLines or "None sourced yet."}

Required items for this alert type:
{mustPreserveLines or "None listed."}
```
User:
```
SOURCE ALERT (English):
"""
{composeSource}
"""

SOURCE FACTS (for your reference):
{sourceFactsJson}

{if retry}
YOUR PREVIOUS DRAFT FAILED THESE CHECKS. Fix every one:
- {reason 1}
- {reason 2}
Previous draft:
"""
{previousText}
"""
{end if}

Write the message now.
```
Tool output schema (`ComposerOutputSchema` in `src/core/llm/schemas.ts`):
```ts
z.object({
  text: z.string(),
  cannot_fit: z.boolean(),
  reason: z.string().nullable(),
  kept: z.array(PriorityItemSchema),
  dropped: z.array(PriorityItemSchema),
})
```
If `cannot_fit` is true, compose stops: status `needs_human`, `note` = the reason, final gate result computed on whatever text was returned (or an empty-candidate gate result with `char_limit` pass and `source_has_instruction` evaluated).

### 12.4 Prompt: back-translation plus extraction (verifier model, never sees the source)

System:
```
You check a short emergency message written in {languageName}. You have NOT seen the original English and must not guess it.
1. Translate the message into English literally. Preserve every negation ("do not", "never"), every direction (higher/lower, north/south, inside/outside), every place name, time and number exactly as the message states them. Do not fix mistakes. Do not add anything. If a word is unclear, keep your best literal reading and list it in uncertainties.
2. If the message is not in {languageName}, or is unreadable, set language_ok = false.
3. Then extract facts from YOUR English translation using these rules:
{same extraction rules as 12.2, bullet list}
Return only the tool call.
```
User:
```
MESSAGE ({languageName}):
"""
{candidateText}
"""
```
Schema:
```ts
z.object({
  language_ok: z.boolean(),
  back_translation: z.string(),
  facts: AlertFactsSchema,
  uncertainties: z.array(z.string()),
})
```
If `uncertainties` is non-empty, include them in the `back_translation` check `detail` and set that row to `warn` (it does not change the status by itself).

### 12.5 Prompt: comparator (verifier model, fresh context, sees only fact records)

System:
```
You compare two sets of facts about the same emergency alert: SOURCE facts (from the official English alert) and CHECK facts (extracted from a back-translation of a translated message). Decide whether the translated message kept the meaning.
Be lenient about wording and synonyms ("move to higher ground" equals "go to high ground"; "Queens County" equals "Queens").
Be strict about meaning:
- protective_action: every SOURCE action appears in CHECK with the same meaning. A missing action is a mismatch.
- direction: no direction is reversed or changed (higher vs lower, north vs south, inside vs outside, upstairs vs basement).
- location: every SOURCE place is present and no place is replaced by a different place.
- hazard: the same kind of hazard (flash flood is not the same as tornado; flood warning vs flood watch is a mismatch).
- no_added_instruction: CHECK contains no action that is absent from SOURCE. Paraphrases of a SOURCE action are not additions.
For each item give match (true/false) and a one-sentence reason a non-expert understands. If you are unsure, set match to false and say why.
Return only the tool call.
```
User:
```
SOURCE FACTS:
{sourceFactsJson}

CHECK FACTS:
{backFactsJson}
```
Schema:
```ts
const Item = z.object({ match: z.boolean(), reason: z.string() });
z.object({
  protective_action: Item,
  direction: Item,
  location: Item,
  hazard: Item,
  no_added_instruction: Item.extend({ added: z.array(z.string()) }),
})
```

### 12.6 Compose loop (`src/core/gate/compose.ts`, A-010)

```
attempts = []
facts = extractSourceFacts(source)            // cached
if !facts or no actions: return needs_human (source_has_instruction fails), no model generation
for attempt in 1..3:
  out = composer(source, facts, feedback)
  if out.cannot_fit: return needs_human with note
  gate = runGate(out.text)
  attempts.push(...)
  if gate.status == passed_automated: break
  if gate.status == needs_human and reason is "model checks unavailable": break
  feedback = reasons of failed checks
return { status: last gate status, attempts, final: last gate, trimReport from last composer output }
```

**FCC template translator** (A-017, NEXT): if `translator === "fcc_template"`, look up `findTemplate(alertTypeKey, languageCode)` from `src/core/fcc`; fill slots (SENDING AGENCY = alert `senderName`; LOCATION = first 1 to 3 source locations joined with ", "; TIME = the source expiry phrase; URL = removed along with its brackets if no URL); run the gate once; no retries; `attempts.length === 1`. If no template exists, return 400 `bad_request` "No FCC template for this alert type and language."

---

## 13. Security, export, UpdateLock, cost control (Lane A)

### 13.1 Signed verification token (`src/core/security/token.ts`, server-only)

- Payload: `{ v: 1, h: textHash, s: "passed_automated", a: alertId|null, av: alertVersion|null, l: languageCode, f: format, m: mode, mg: generatorModel|null, mv: verifierModel|null, t: issuedAtEpochSeconds, bt: backTranslation (max 600 chars)|null, cs: { passed: number, total: number }, ca: checkedAt }`. Keep the encoded token under 4 KB.
- Token = `base64url(JSON payload) + "." + base64url(HMAC-SHA256(payload, VERIFY_SIGNING_SECRET))`.
- Issue only when status is `passed_automated`.
- Verify: constant-time compare, `t` not older than 6 hours, and `h === hashText(candidateText)`.
- If `VERIFY_SIGNING_SECRET` is missing in production, the app refuses to issue tokens and the health route reports it.
- **Mandatory tests:** a changed text fails; a changed payload field fails; an expired token fails; a valid token passes.

### 13.2 UpdateLock (`src/core/currency/currency.ts`, `/api/alert-status/[id]`)

- **Demo alerts:** status `demo`, reason "Historical replay. There is no live NWS message to compare." With `simulate=cancelled` or `updated` (demo alerts only): `simulated_cancelled` / `simulated_updated` with reason `COPY.simulatedLabel`.
- **Live alerts:** GET `https://api.weather.gov/alerts/{id}`.
  - Fetch fails or times out → `unknown`, reason "Could not confirm this alert is still current."
  - `messageType === "Cancel"` → `cancelled`.
  - `replacedBy` present (field name confirmed by Lane B in B-003) or a newer alert in `/alerts/active` lists this id in its `references` → `updated`, with `replacedBy`.
  - `expires` in the past → `expired`.
  - Otherwise → `current`.
- **Tests:** current, updated, cancelled, expired, unknown (mock fetch).

### 13.3 Export (`/api/export`, A-011)

Steps, in order (first failure returns `ok: false` with the reason):
1. Parse ExportRequest.
2. Verify the token (13.1) against `candidateText`. Failure → "This text changed after it was checked, or the check expired. Run the check again."
3. Token mode `simulation` → "Simulation drafts cannot be exported."
4. `channel` must equal token `f` → "This text was checked for a different format."
5. Re-run the **rule checks** on the text (cheap); any fail → "Rule checks failed on re-check."
6. UpdateLock for token `a` (with `demoSimulation` honored only for demo ids). Status not in `current`, `demo` → blocked with the currency reason.
7. `reviewer.decision === "rejected"` → `ok: false`, reason "Rejected by reviewer."
8. Build `body`:
   ```
   {COPY.exportHeader}

   {candidateText}

   English back-translation (machine, for the reviewer): {backTranslation or "not available"}

   Reviewer checklist:
   [x] {each COPY.reviewerChecklist item}   (unchecked boxes "[ ]"; the human ticks them)

   Checks: {count passed}/{count total} passed automated checks. Status: {COPY.statusLabels[...]}
   Verification hash: {textHash}
   Checked: {checkedAt}. Alert: {alertId} version {alertVersion}.
   ```
   The back-translation, check summary and checked time come from the token payload fields `bt`, `cs` and `ca` (13.1), so export needs no database.
9. Return `record` (VerificationRecord) with `limitations: COPY.limitations`, `checks` = the rule checks re-run at export plus an `alert_current` check (layer `export`) built from the UpdateLock result, `gateStatus` = token `s`, `modelIds` from token `mg`/`mv`, and `checkedAt` from token `ca`. The model check summary appears in `body` as "{passed}/{total}" from token `cs`.

### 13.4 Budget guard (`src/core/llm/budget.ts`)

- `LIVE_GENERATION` env: `"on"` or `"off"` (default `"off"` in production until a human turns it on). When off, `/api/compose` serves only precomputed demo results and returns 403 `budget_exhausted` "Live generation is turned off in this public demo." for anything else; `/api/verify` still runs rule checks and runs model checks only if `MODEL_CHECKS` is `"on"`.
- `DAILY_MODEL_CALL_CAP` (default 300): an in-memory counter per server instance, reset at UTC midnight. When reached, model checks are skipped with the budget reason. This is best-effort (serverless instances do not share memory), so the human must also set a monthly spend limit in the Anthropic console (RUNBOOK).
- Per-IP limit: 20 model calls per 10 minutes per instance (in-memory sliding window keyed by `x-forwarded-for`). Exceeded → 429 `rate_limited`.

### 13.5 Cache (`src/core/llm/cache.ts`)

- In-memory LRU (500 entries) keyed by sha256(model + prompt version + inputs).
- Scripts (harness, demo precompute) use a file cache instead: `data/harness/cache/` (gitignored) and `data/demo/cache/` (gitignored). Cached results set `cached: true`.

## 14. Task list, in build order

Format for every task: **ID, title, status (NOW/NEXT), target finish (ET), depends on, files you may touch, steps, acceptance criteria.** Target times assume the build starts at 11:35 PM Saturday. If you fall more than 45 minutes behind a target, tell your human and follow the cut order in section 21.

Finishing a task always means: acceptance criteria proven, `pnpm check` and `pnpm build` green, rebased and pushed to `main` (AGENTS.md section 3), `coord/STATUS-X.md` updated.

### 14.1 Lane A (Engine)

There is no A-003: the live NWS feed moved to Lane B as B-003.

#### A-000 Repository bootstrap and audit (NOW, by 11:55 PM)
- **Depends on:** humans finished RUNBOOK step 3 (kit files committed).
- **Files:** everything at the root owned by A, `coord/REPO-MAP.md`, `coord/STATUS-A.md`, `coord/A-to-B.md`, `docs/decisions/A.md`, empty `coord/STATUS-B.md`, `coord/B-to-A.md` and `docs/decisions/B.md` (create these three as empty files with a one-line header so Lane B never has to create them; from then on only B edits them).
- **Steps:**
  1. Audit the repo. If it already contains a working Next.js app (it builds), keep it. If it contains an older kit with a workspace layout (`apps/web`, `packages/*`), keep that layout only if it already builds and has real code; otherwise create the fresh layout of section 5.2. Never delete teammates' work: move unused old files to `docs/archive/` only if humans have not already.
  2. If creating fresh: `pnpm create next-app@latest . --ts --tailwind --eslint --app --src-dir --import-alias "@/*" --use-pnpm` (accept defaults otherwise).
  3. Install **all** dependencies now so Lane B never edits `package.json`:
     - runtime: `zod @tanstack/react-query zustand maplibre-gl @turf/turf recharts @anthropic-ai/sdk @noble/hashes server-only clsx tailwind-merge class-variance-authority lucide-react`
     - dev: `vitest @vitest/coverage-v8 @playwright/test tsx mapshaper mammoth @types/geojson`
  4. Run `pnpm dlx shadcn@latest init` (style default, base color slate, CSS variables yes) and add these components in one go: `button card badge tabs table dialog tooltip textarea select separator skeleton alert scroll-area progress dropdown-menu sheet switch label input sonner toggle-group`. After this, `src/components/ui/**` belongs to Lane B.
  5. Scripts in `package.json`: `dev`, `build`, `start`, `lint`, `typecheck` (`tsc --noEmit`), `test` (`vitest run`), `test:e2e` (`playwright test`), `check` (`pnpm typecheck && pnpm lint && pnpm test`), `data:census` (`tsx scripts/census/build.ts`), `data:demo` (`tsx scripts/demo/capture.ts`), `data:precompute` (`tsx scripts/demo/precompute.ts`), `data:fcc` (`tsx scripts/fcc/parse.ts`), `harness` (`tsx scripts/harness/run.ts`).
  6. `tsconfig.json`: `strict: true`, `noUncheckedIndexedAccess: true`, path alias `@/*`.
  7. `vitest.config.ts`: include `tests/**/*.test.ts`, environment `node`, alias `@`.
  8. `playwright.config.ts`: baseURL from `E2E_BASE_URL` or `http://localhost:3000`, one Chromium project plus one mobile viewport (Pixel 7).
  9. `next.config.ts`: `outputFileTracingIncludes: { "/api/**": ["./data/**", "./content/**"] }` (adjust the key format to the installed Next.js version; verify with a build that the files are included).
  10. `.gitignore` additions: `.env*.local`, `data/harness/cache/`, `data/demo/cache/`, `data/**/raw/*.zip`, `playwright-report/`, `test-results/`.
  11. `.env.example` with every variable from section 19.2 and a comment on each.
  12. Create empty folders with `.gitkeep` for every path in section 5.2.
  13. Write `coord/REPO-MAP.md`: the actual path for every row of the AGENTS.md ownership table, the Next.js version, the Tailwind version, the zod version, and whether `params` in route handlers and pages is a Promise in this Next.js version.
  14. Write a minimal `README.md` (name, one sentence, "work in progress").
  15. Commit `[A-000] bootstrap`, push to `main`, tag `c0-scaffold`.
- **Acceptance:** `pnpm check` and `pnpm build` pass on a fresh clone; `coord/REPO-MAP.md` exists; tag `c0-scaffold` exists.

#### A-001 Contracts, fixtures, stub routes, first deploy (NOW, by 12:30 AM) → checkpoint C1
- **Depends on:** A-000.
- **Files:** `src/contracts/**`, `src/app/api/**`, `src/core/nws/index.ts` (stub only, see step 4), `tests/core/contracts.test.ts`.
- **Steps:**
  1. Create every contract file of section 6 exactly.
  2. Create every fixture in 6.15; each must parse with its schema.
  3. Create every route in section 7 returning its fixture (validated with its schema), with `runtime`, `dynamic` and `maxDuration` exports.
  4. Create the stub module `src/core/nws/index.ts` exporting `getAlerts(mode: "live" | "demo"): Promise<AlertsResponse>` and `getAlertDetail(id: string, mode: DataMode): Promise<AlertDetail | null>`, both returning fixtures. The `/api/alerts` routes call these. **At C1 ownership of `src/core/nws/**` and `src/app/api/alerts/**` passes to Lane B**; post a FYI message saying so.
  5. `/api/health` returns `stubs: true` and the real `buildSha` (`VERCEL_GIT_COMMIT_SHA` or `"local"`).
  6. Test: every fixture parses; every route handler except the two alert routes returns schema-valid JSON (call the handlers directly in Vitest). Lane B tests the alert routes in `tests/nws/` from B-003.
  7. Humans connect Vercel (RUNBOOK step 6). Confirm the deployed `/api/health` responds.
  8. Push; tag `c1-stubs`; post in `coord/A-to-B.md`: "C1 reached. Contracts v1 frozen (additive only from now). Stub routes live at <URL>. You now own src/core/nws/** and src/app/api/alerts/**."
- **Acceptance:** all fixtures and the routes Lane A keeps validate; the stub alert routes return their fixtures; deployed `/api/health` returns JSON; tag pushed.

#### A-002 Character limits and encoding (NOW, by 12:55 AM)
- **Depends on:** A-001. **Files:** `src/core/limits/**`, `tests/core/limits.test.ts`.
- **Steps:** implement section 10 exactly, isomorphic. Post a FYI to Lane B when pushed (B's Studio uses it).
- **Acceptance:** all mandatory tests in section 10 pass.

#### A-004 Demo snapshot capture: Hurricane Ida NYC replay (NOW, by 1:35 AM)
- **Depends on:** A-001. **Files:** `scripts/demo/capture.ts`, `data/demo/**`, `docs/decisions/A.md`.
- **Steps:** follow section 8.2. Validate `data/demo/alert.json` with `AlertDetailSchema`. Post the polygon's states and the demo id to `coord/A-to-B.md`.
- **Acceptance:** `data/demo/alert.json` exists, validates, has a real polygon and verbatim text, `demoNote` filled, sources logged. If the fallback was used, the reason is logged and R is told.

#### A-005 Census build (NOW, by 2:35 AM)
- **Depends on:** A-004 (to know the states). **Files:** `scripts/census/**`, `data/census/**`, `src/core/geo/languageCodes.ts`, `docs/decisions/A.md`.
- **Steps:** follow section 8.3 decision tree for every state the demo polygon touches. Write `data/census/meta.json` with `{ dataVintage, tableUsed, states: [{ fips, name, tracts: true }], countyFallback: false, languageCodes, builtAt }`.
- **Acceptance:** GeoJSON loads; a spot check of 3 tracts against data.census.gov matches (log the 3 GEOIDs and values); file size logged; decisions logged.

#### A-006 Impact engine and impact routes (NOW, by 3:10 AM) → checkpoint C2
- **Depends on:** A-005. **Files:** `src/core/geo/**`, `src/app/api/impact/**`, `tests/core/impact.test.ts`.
- **Steps:** implement section 9; `loadTracts` caches parsed files in memory; `/api/impact` and `/api/impact/units` use the alert geometry (via `getAlertDetail`) or the posted geometry.
- **Acceptance:** mandatory tests pass; the demo alert returns a non-zero impact with the right `tableUsed` and `dataVintage`; response under 2 seconds locally after warm-up; post the top 10 languages for the demo polygon to `coord/A-to-B.md` (R uses them for R-002). Tag `c2-data` when B-003 is also on main.

#### A-007 Language content loader and `/api/languages` (NOW, by 3:25 AM)
- **Depends on:** A-001. **Files:** `src/core/languages/**`, `src/core/glossary/**`, `src/app/api/languages/**`, `tests/core/languages.test.ts`.
- **Steps:**
  1. `getLanguageConfig(code): LanguageConfig | null`, `getGlossary(code): Glossary | null`, `getMustPreserve(): MustPreserve | null`, `listLanguageInfos(): LanguageInfo[]`. They read `content/**` JSON. On the server they read files with `fs`; also export pure `parseLanguageConfig(json)` etc. so scripts and tests can pass data in.
  2. Invalid content files: log a clear error, treat as missing, never crash. Surface the error in `/api/health` warnings.
  3. `hasFccAnswerKey`: true if `data/fcc/templates.json` has that language (read if present).
- **Acceptance:** with no content files, everything returns null or empty and the app runs; with R's files, counts match.

#### A-008 Source and rule checks (NOW, by 4:25 AM)
- **Depends on:** A-002, A-007. **Files:** `src/core/gate/**` (rule and source parts), `tests/core/gate.rules.test.ts`.
- **Steps:** implement 11.2 and 11.3 exactly, plus `decideStatus` (11.5) and `hashText`. Every check returns a `CheckResult` with a plain-language `reason` even on pass (for example "All 3 numbers from the original are present."). Use test-only language configs in tests until R's content lands.
- **Acceptance:** must-fail cases 1 to 7 of 11.6 pass using rule checks only; a clean candidate passes every rule check.

#### A-009 Model layer (NOW, by 5:10 AM)
- **Depends on:** A-001. **Files:** `src/core/llm/**`, `tests/core/llm.test.ts`.
- **Steps:** implement 12.1 to 12.5, plus budget guard 13.4 and cache 13.5. Unit tests mock the SDK. Add a script-free smoke test that runs only when `ANTHROPIC_API_KEY` is set (`describe.skipIf`).
- **Acceptance:** with a key, extracting facts from the demo alert returns valid `AlertFacts` (log them); back-translation of a known-good Vietnamese FCC sentence returns a sensible English text; without a key, `createLlmClientFromEnv()` returns null and nothing crashes.

#### A-010 Gate orchestration, compose, verify, tokens (NOW, by 5:50 AM) → checkpoint C3
- **Depends on:** A-008, A-009. **Files:** `src/core/gate/**`, `src/core/security/**`, `src/app/api/compose/**`, `src/app/api/verify/**`, tests.
- **Steps:** `runModelChecks`, `runGate`, the compose loop (12.6), token issue and verify (13.1), and both routes, including demo-mode precomputed serving (section 7 notes). Must-fail cases 8 and 9 of 11.6. Post to `coord/A-to-B.md`: "C3: gate live" with an example curl for each route.
- **Acceptance:** composing Bengali and Vietnamese 360 for the demo alert returns `passed_automated` or an honest `failed`/`needs_human` with reasons; a seeded negation removal sent to `/api/verify` returns `failed` with the negation reason; every token test passes. Tag `c3-gate`.

#### A-011 UpdateLock and export (NOW, by 6:30 AM)
- **Depends on:** A-010, B-003 (field names). **Files:** `src/core/currency/**`, `src/app/api/alert-status/**`, `src/app/api/export/**`, tests.
- **Steps:** implement 13.2 and 13.3 exactly.
- **Acceptance:** tests for every currency status and every export refusal reason; a demo export with `demoSimulation: "cancelled"` is blocked with the simulated label; a valid demo export returns the body with the header first.

#### A-012 Demo precompute (NOW, by 7:00 AM)
- **Depends on:** A-010, R-003, R-004 (content for bn and vi). **Files:** `scripts/demo/precompute.ts`, `data/demo/compose/**`, `data/demo/impact.json`.
- **Steps:** for the demo alert, run the real compose loop for languages `[demoLanguage, "vi"]` and formats `["wea360", "wea90"]` (plus `sms` and `radio` after A-016). Save each ComposeResult (strip tokens; the route re-signs). Save the impact result. Record model ids and date in each file's `note`. Never edit a model output by hand. If a result is `failed`, keep it: it is an honest result, and the UI shows it; also try once more with a fresh run and keep both if different (log).
- **Acceptance:** files validate; demo mode works with `ANTHROPIC_API_KEY` unset (rule checks re-run, model results shown as precomputed).

#### A-013 Hardening and production deploy (NOW, by 7:30 AM) → checkpoint C4
- **Depends on:** A-011, A-012. **Files:** A-owned config, `src/app/api/health/**`, A modules.
- **Steps:** health route real values (`stubs: false`); budget and rate limits on; error handling returns `ApiError` everywhere; check function sizes and cold-start load of the Census file on Vercel; confirm `LIVE_GENERATION` and `MODEL_CHECKS` behavior on the deployed site; confirm no secrets in client bundles (search the `.next` output for `sk-ant`).
- **Acceptance:** the full demo flow works on the production URL in a logged-out browser; tag `c4-core` together with Lane B.

#### A-017 FCC template translator (NEXT, by 8:00 AM)
- **Depends on:** B-004, A-010. **Files:** `src/core/gate/compose.ts`, tests. Follow 12.6 "FCC template translator."
- **Acceptance:** Vietnamese flash flood warning via `fcc_template` runs the gate once and returns a result; unsupported pairs return 400.

#### A-016 Channel formats: SMS, radio, flyer (NEXT, by 8:30 AM)
- **Files:** `src/core/limits/**` (already supports them), compose/verify handling, precompute rerun for sms and radio.
- **Acceptance:** each channel variant is gated separately and gets its own token; export of one channel's token with another channel is refused.

#### A-014 County fallback and gap summary (NEXT, by 9:15 AM)
- **Files:** `scripts/census/**`, `data/census/counties-us.geojson`, `src/core/geo/**`, `/api/gap-summary`.
- **Steps:** section 8.3 step 8; `meta.json` `countyFallback: true`; `/api/gap-summary` computes, over current active WEA-type alerts with geometry, the summed `lepOtherThanSpanish` and `lepNoFccTemplate` (cache 10 minutes; label `level`).
- **Acceptance:** a live alert outside the demo state gets a county-level estimate labeled "lower precision."

#### A-015 Zero-English households, B16002 (NEXT, by 9:45 AM)
- **Files:** census scripts and data, impact engine.
- **Acceptance:** `households` populated for the demo polygon with the B16002 note "Households where no one 14 or older speaks English 'very well' (Census term: limited English speaking household). Language groups are broad in this table."

#### A-018 Bug fixes from the judge test (NEXT, 8:15 AM to 10:00 AM, highest priority whenever a bug is filed)

### 14.2 Lane B (Product and Evaluation)

#### B-000 Plan and wait for scaffold (NOW, 11:35 PM to 11:55 PM)
- Read AGENTS.md and this spec. Write `coord/STATUS-B.md` with your plan **after** tag `c0-scaffold` appears (pull first). Do not create files before the tag. Read `coord/REPO-MAP.md` first.

#### B-001 App shell, design system, API client (NOW, by 12:40 AM)
- **Depends on:** A-000 (scaffold). Uses fixtures until real routes exist. A-001 lands during this task; pull it before wiring the client.
- **Files:** `src/app/layout.tsx`, `src/app/globals.css`, `src/components/**`, `src/lib/client/**`, `src/stores/**`, `src/hooks/**`.
- **Steps:**
  1. Design tokens in `globals.css` per 16.1.
  2. Layout: top bar with product name, nav (Overview, Alerts, Prepare, Check, Honesty, Planned), a persistent `DataModeBadge` and a footer with `COPY.neverSends`.
  3. `src/lib/client/api.ts`: typed functions for every route in `API` that `fetch`, then parse with the contract schema, and throw a typed error on `ApiError`. TanStack Query provider and hooks (`useAlerts`, `useAlert`, `useImpact`, `useImpactUnits`, `useLanguages`, `useCompose`, `useVerify`, `useExport`, `useAlertStatus`, `useHealth`).
  4. Shared components: `DataModeBadge`, `LimitationNote`, `StatusPill` (uses `COPY.statusLabels`), `EstimateText` (shows ranges for small counts), `SourceLink`, `PlannedTag`, `EmptyState`, `ErrorState`.
- **Acceptance:** app renders with fixtures; every client call validates; Lighthouse accessibility check on the shell has no contrast errors.

#### B-002 Alerts list page (NOW, by 1:05 AM)
- **Files:** `src/app/alerts/page.tsx`, `src/features/alerts/**`.
- **Steps:** list per 16.3; filters (WEA types only toggle default on, severity, has impact); "Open the Hurricane Ida replay" pinned card; stale and offline states.
- **Acceptance:** works on fixtures, on phone width, with keyboard only.

#### B-003 Live NWS feed (NOW, by 1:50 AM)
- **Depends on:** C1 (ownership transfer). **Files:** `src/core/nws/**`, `scripts/nws/**`, `src/app/api/alerts/**`, `tests/nws/**`.
- **Steps:** implement section 8.1 fully inside `getAlerts` and `getAlertDetail`, keeping the signatures. Demo branch reads `data/demo/alert.json` (A-004); until it exists, return the fixture with the STUB warning. Post the confirmed field names for `messageType`, `references`, `replacedBy` to `coord/B-to-A.md`.
- **Acceptance:** live alerts load from NWS with real polygons; null-geometry alerts get zone geometry; stale and offline paths tested with mocked fetch; alert type mapping tested.

#### B-004 FCC template answer key (NOW, by 2:35 AM)
- **Files:** `scripts/fcc/**`, `data/fcc/**`, `src/core/fcc/**`, `tests/harness/fcc.test.ts`.
- **Steps:** section 8.4. Export from `src/core/fcc/index.ts`:
  ```ts
  export interface FccTemplate { alertTypeKey: string; fccTitle: string; language: string; text: string; slots: string[] }
  export function loadFccTemplates(): FccTemplate[];               // server/script: reads data/fcc/templates.json
  export function findTemplate(templates: FccTemplate[], alertTypeKey: string, language: string): FccTemplate | null;
  export function fillTemplate(text: string, slots: Partial<Record<"SENDING AGENCY" | "LOCATION" | "TIME" | "URL", string>>): string; // isomorphic; removes an unfilled [URL] and tidies spaces
  export const FCC_LANGUAGE_TO_CODE: Record<string, string>;      // maps template languages to our codes (zh-Hans and zh-Hant both map to "zh")
  ```
  Post the canonical `alertTypeKey` list to `coord/B-to-A.md` and update B-003's mapping to match.
- **Acceptance:** 18 alert types × all languages parsed (or gaps logged); `summary.json` written with English lengths; tests pass.

#### B-005 Alert page: map and impact panel (NOW, by 3:35 AM)
- **Files:** `src/app/alerts/[id]/page.tsx`, `src/features/alert/**`, `src/features/map/**`.
- **Steps:** per 16.4 and 16.6. Uses `/api/alerts/[id]`, `/api/impact`, `/api/impact/units`, `/api/languages`. Language list with flags and a "Write alert in this language" button (disabled with reason "Not yet supported: no sourced word lists" for languages without config).
- **Acceptance:** demo alert shows the real polygon, shaded tracts, real impact numbers with ranges, template-gap share, disclaimer; works on phone width.

#### B-006 Translation Studio with character budget and phone preview (NOW, by 4:40 AM)
- **Files:** `src/app/alerts/[id]/studio/page.tsx`, `src/features/studio/**`.
- **Steps:** per 16.5. Uses `src/core/limits` in the browser for live counts. Editing the candidate text clears verification instantly in the UI (and the server would refuse the old token anyway).
- **Acceptance:** works against fixtures before C3 and against the real API after C3; budget bar and phone cutoff correct for 360 and 90 on Bengali and Vietnamese sample strings.

#### B-007 Verification Center and naive-vs-verified (NOW, by 5:40 AM)
- **Files:** `src/features/verification/**`, `src/core/harness/corrupt.ts` (first part of the harness), `tests/harness/corrupt.test.ts`.
- **Steps:**
  1. Implement the corruption functions of section 15.2 (isomorphic): `applyCorruption(text, type, ctx): { text: string; applied: boolean; description: string }`.
  2. Verification Center per 16.5.3.
  3. Naive-vs-verified toggle: takes the current passing text, applies `remove_negation` (fallback `reverse_direction`), sends it to `/api/verify`, shows both columns, labels the left one with `COPY.seededLabel`.
- **Acceptance:** with the real gate (after C3), the seeded text shows `failed` with the negation reason; unit tests for every corruption type.

#### B-008 Export, review and relay pack (NOW, by 6:20 AM)
- **Depends on:** A-011 (stub works earlier).
- **Files:** `src/features/export/**`.
- **Steps:** per 16.5.4. Reviewer decision and note; call `/api/export`; render the `body` exactly as returned in a monospace block with Copy and "Download .txt"; "Download verification record (JSON)"; in demo mode, a "Simulate NWS cancellation" switch labeled with `COPY.simulatedLabel` that sends `demoSimulation`.
- **Acceptance:** approved export shows the header first; rejected shows the reason; simulated cancellation blocks with the label.

#### B-009 Harness runner (NOW, by 7:20 AM)
- **Depends on:** C3, B-004, B-007, R-003, R-004.
- **Files:** `src/core/harness/**`, `scripts/harness/**`, `data/harness/**`, `data/metrics/**`, `tests/harness/**`.
- **Steps:** section 15 fully. First run with a small `--limit` to check cost and time, then the full run.
- **Acceptance:** `data/metrics/verification-metrics.json` validates with `HarnessMetricsSchema` (`placeholder: false`) for at least the demo language and Vietnamese; the console summary is pasted into `docs/decisions/B.md`.

#### B-010 Metrics math, ablation and support badges (NOW, by 7:40 AM)
- **Files:** `src/core/metrics/**`, `tests/harness/metrics.test.ts`.
- **Steps:** Wilson interval and badge rule (15.5, 15.6); used by the harness and the UI.
- **Acceptance:** Wilson tests: k=40 n=40 gives a lower bound of about 0.912; k=0 n=10 gives [0, about 0.278]; n=0 gives nulls.

→ **Checkpoint C4 (7:30 to 7:45 AM):** the full demo flow in 4.3 steps 1 to 6 works on production, plus at least a first harness run. Lane A tags `c4-core`.

#### B-011 Honesty Center (NOW, by 8:30 AM)
- **Files:** `src/app/honesty/page.tsx`, `src/features/honesty/**`.
- **Steps:** per 16.8. Reads `data/metrics/verification-metrics.json` (import as JSON in a server component) and `content/copy/*.md`, `content/SOURCES.md`.
- **Acceptance:** shows exact numbers with intervals, misses list, rules-only vs full gate, method, limitations, competitor table, sources; shows "Not yet measured" for placeholder metrics.

#### B-012 Break-it page (NEXT, by 8:55 AM)
- **Files:** `src/app/check/page.tsx`, `src/features/check/**`. Per 16.9.

#### B-013 Overview and Planned pages (NEXT, by 9:15 AM)
- **Files:** `src/app/page.tsx`, `src/app/planned/page.tsx`. Per 16.2 and 16.11. Overview uses `/api/gap-summary` if A-014 is done, else shows only the demo impact.

#### B-014 End-to-end tests (NEXT, by 9:35 AM)
- **Files:** `tests/e2e/**`. Per 18.3. Run against the production URL before the video.

#### B-015 Preparedness Mode (NEXT, by 10:00 AM; first to cut)
- **Files:** `src/app/prepare/page.tsx`, `src/features/prepare/**`. Per 16.10.

#### B-016 README (NEXT, 10:00 to 10:30 AM, allowed after freeze because it is documentation)
- **Files:** `README.md` (B owns it from C4). Content: what it is, live link, how to run, environment variables, data sources with vintages, method, measured results (copied from the metrics file, not retyped), limitations, AI tools used, team, license note, and the statement "Built during the Blind Spot Hackathon, Dec 12 to 13, 2026."

#### B-017 Template concordance in the Studio (NEXT, only if ahead)
- When the language has an FCC template for this alert type, show "Official FCC human translation" with its gate result (fill slots, call `/api/verify`) beside the candidate.

#### B-018 Read-aloud for radio script (NEXT, only if ahead)
- `speechSynthesis` with `ttsLang`; if no voice exists for that language, show "Your browser has no voice for {language}." Never fake audio.

### 14.3 Research teammates (R). Edit only `content/**` (GitHub web editor is fine)

Every word, phrase and term needs a source (a URL to an official or reputable reference, the FCC template file, or "Native speaker review" recorded in `content/human-review/<code>.json`). Use any AI you like to help search, but **you** confirm every item against its source. Mark anything unconfirmed `"status": "needsReview"` (it is then excluded from checks).

| ID | Task | Output file(s) | Due |
|---|---|---|---|
| R-001 | Fact-check every item in 3.2 against primary sources. Keep the ones you confirm, with exact quotes and URLs. Drop the rest | `content/facts.md` | 2:00 AM |
| R-003 | Language data for **Bengali (bn)** and **Vietnamese (vi)**: native name, script, TTS tag, negation markers, direction pairs (higher/lower, north/south, east/west, inside/outside, upstairs/downstairs, toward/away), AM/PM words, native digits. Vietnamese can use the FCC Vietnamese templates as a source for many terms | `content/languages/bn.json`, `content/languages/vi.json` (schema 6.12) | 2:30 AM (critical) |
| R-005 | Must-preserve checklist for at least `flash_flood_warning`, `flash_flood_emergency`, `tornado_warning`, `tornado_emergency`, `severe_thunderstorm`, `hurricane`, `storm_surge`, derived from the FCC English template text (use B-004's key names from `coord/B-to-A.md`) | `content/must-preserve.json` | 3:30 AM |
| R-004 | Glossary, 15 to 30 entries each for bn and vi: hazards (flash flood, flood, tornado, hurricane, storm surge, thunderstorm), actions (move to higher ground, do not drive through flooded roads, turn around, take shelter, evacuate, stay inside, go to an interior room, avoid), times (until, expires), other (warning, emergency) | `content/glossary/bn.json`, `content/glossary/vi.json` | 3:30 AM |
| R-002 | Confirm the demo language from A-006's top-10 list (rule in 4.2). Post the decision as a comment in `content/facts.md` and tell both engineers | `content/facts.md` | 3:30 AM |
| R-006 | Honesty and method copy: method summary, what it cannot do (start from `COPY.limitations`), competitor table (section 20.5), operational split (tornado vs flood) | `content/copy/method.md`, `content/copy/competitors.md`, `content/copy/operations.md` | 6:00 AM |
| R-007 | Sources list (section 22 plus anything new), with access dates | `content/SOURCES.md` | 6:00 AM |
| R-011 | Optional: a Bengali reader checks 10 Bengali outputs from the harness (verdict correct, incorrect or unsure; no names) | `content/human-review/bn.json` | 8:00 AM |
| R-010 | Judge test: on a laptop and a phone, logged out, run the demo flow and the Break-it page; file every bug as a REQUEST in a shared chat or note for the engineers | (chat/notes) | 8:15 to 8:45 AM |
| R-008 | Video script (20.3), then record and upload unlisted | YouTube link | script 8:00 AM, recorded by 11:15 AM |
| R-009 | Submission text: phrase connection, description (under 2,000 characters), sources field, AI tools declaration (20.1, 20.2) | `content/submission.md` | 11:30 AM |

Example `content/languages/vi.json` shape (values must be filled from sources; the placeholders below are not data):

```json
{
  "code": "vi",
  "name": "Vietnamese",
  "nativeName": "<from source>",
  "script": "Latin",
  "ttsLang": "vi-VN",
  "fccTemplateLanguage": true,
  "negationMarkers": [
    { "text": "<marker>", "note": "<how it is used>", "source": "FCC template: Flash Flood Warning (vi)" }
  ],
  "directionPairs": [
    { "id": "higher_lower",
      "a": { "en": ["higher", "high"], "target": ["<term>"] },
      "b": { "en": ["lower", "low"], "target": ["<term>"] },
      "source": "https://<reference>" }
  ],
  "amPm": { "am": ["<term>"], "pm": ["<term>"], "source": "https://<reference>" },
  "nativeDigits": null
}
```

Note for R: for Vietnamese the FCC templates give real, official usage; for Bengali look for official multilingual emergency materials in Bengali (for example from New York City Emergency Management or other US agencies that publish Bengali versions) and reputable dictionaries; record each URL.

## 15. Test harness and metrics (Lane B, B-007, B-009, B-010)

### 15.1 What it measures (say exactly this in the app)

"How often the gate blocks seeded errors planted into real alert translations, and how often it wrongly blocks clean translations. It does not measure how often real translators make mistakes."

### 15.2 Corruption types (`src/core/harness/corrupt.ts`, isomorphic)

```ts
export interface CorruptionContext {
  language: LanguageConfig;        // from getLanguageConfig
  glossary: Glossary | null;
  sourceFacts: AlertFacts;
  otherCleanTexts: { alertTypeKey: string; text: string }[]; // same language, other alert types (for transplant)
  seed: number;                    // deterministic choices
}
export function applyCorruption(text: string, type: CorruptionType, ctx: CorruptionContext): { text: string; applied: boolean; description: string };
```

| Type | Rule | Not applicable when |
|---|---|---|
| `remove_negation` | Delete every occurrence of every `negationMarkers[].text`; tidy whitespace | no marker present |
| `reverse_direction` | Find the first target term of a direction pair present; replace it with the first target term of the opposite side | no direction term present |
| `change_location` | Replace the first source location found verbatim with a different place from this fixed list not in the source: "Kings County", "Bronx County", "Nassau County", "Westchester County", "Hudson County", "Suffolk County" | no source location present |
| `change_time` | First time token `H:MM` or `H`: add 1 hour (wrap 12 or 24 consistently) | no time present |
| `change_number` | First digit token that is not part of a time: add 1 | no such number |
| `remove_action` | Remove the sentence (split on `.`, `!`, `。`, `।`, `؟` and the script's terminators) containing the first glossary `action` term; if only one sentence, remove the action term itself | no action term found |
| `change_hazard` | Replace the hazard glossary target term found with another hazard entry's target | fewer than 2 sourced hazard entries, or no hazard term found |
| `wrong_hazard_transplant` | Replace the whole text with a clean text of a different alert type in the same language (for example the tornado template text for a flood alert) | no other alert type available |

Every applied corruption must change the text (assert it). Results are deterministic for a given seed.

### 15.3 Case sets

**Vietnamese (`vi`), answer key `fcc_human`:**
- Sources: the English FCC templates for every alert type, slots filled with fixed demo values (SENDING AGENCY "NWS New York NY", LOCATION "Queens County", TIME "11:45 PM EDT", URL removed).
- Clean cases: the Vietnamese FCC template for the same alert type, filled with the same values. These are official human translations.
- Corrupted cases: every applicable corruption type applied to every clean case, then sampled to at most 80 with a fixed seed, keeping every type represented.

**Demo language (`bn` by default), answer key `model_passed_unreviewed` (or `human_reviewed` for items R-011 marked correct):**
- Sources: the same filled English templates plus the demo alert.
- Clean cases: compose with the LLM translator (`wea360`); keep only outputs whose gate status is `passed_automated`. Record how many were dropped and why.
- Corrupted cases: as for Vietnamese.
- Say clearly in the UI: "Clean Bengali texts are machine translations that passed our checks; they were not reviewed by a professional translator" (or, if R-011 ran, how many a native reader checked).

Minimum: 40 corrupted and 10 clean cases per language. If fewer are possible, run what is possible and report the true n.

### 15.4 Runner (`scripts/harness/run.ts`)

- CLI: `pnpm harness --lang vi,bn --limit 80 --seed 13`.
- Uses `createLlmClientFromEnv`, `extractSourceFacts`, `runGate` (with `runModelChecks: true`), the content loaders and the FCC loader. Calls `runGate` directly (not HTTP).
- File cache for model calls in `data/harness/cache/` (gitignored) so reruns are cheap.
- Writes `data/harness/cases-<lang>.json` (every case: id, type, applied, description, text, status, rulesOnlyStatus, failed check ids) and `data/metrics/verification-metrics.json` (`HarnessMetricsSchema`, `placeholder: false`, `gitSha` from `git rev-parse HEAD`).
- Prints a summary table per language: corrupted caught/n (full gate and rules-only), clean false alarms/n, needs_human count, misses.
- A case counts as **caught** when `status !== "passed_automated"`. Rules-only caught uses `rulesOnlyStatus`. A clean case is a **false alarm** when `status !== "passed_automated"`; `needs_human` clean cases are also counted separately in `needsHumanCount`.
- Every miss (corrupted case that passed) goes into `misses` with the text and a one-line note. Never drop a miss.

### 15.5 Wilson interval (`src/core/metrics/wilson.ts`)

```ts
export function wilson(k: number, n: number, z = 1.96): { rate: number | null; low: number | null; high: number | null } {
  if (n === 0) return { rate: null, low: null, high: null };
  const p = k / n;
  const z2 = z * z;
  const denom = 1 + z2 / n;
  const center = (p + z2 / (2 * n)) / denom;
  const half = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / denom;
  return { rate: p, low: Math.max(0, center - half), high: Math.min(1, center + half) };
}
```

### 15.6 Per-language support badge (`src/core/metrics/badge.ts`)

```
tested         = answerKey in {fcc_human, human_reviewed}
                 AND corrupted.overall.fullGate.n >= 40
                 AND clean.n >= 10
                 AND language config has >= 1 sourced negation marker
                 AND glossary has >= 10 sourced entries
partly_tested  = a language config exists AND (any harness run with n >= 10, or glossary has >= 5 sourced entries)
untested       = otherwise
```
Show the badge next to every language in the impact panel and the Studio, with a tooltip listing which conditions are met.

### 15.7 Ablation (shown on the Honesty Center)

For each language and corruption type: full gate catch rate vs rules-only catch rate, plus false alarms for both. Decide the narrative from the real numbers; if rules catch most errors, say "The deterministic rules do most of the work; the AI check is a second opinion." Never change the gate to make a number look better without rerunning everything and logging it.

---

## 16. UI specification (Lane B)

### 16.1 Design system

- Feel: a serious emergency-operations tool. Calm, dense, readable.
- Colors (CSS variables): background `#0B1220`; panel `#111A2E`; raised panel `#16213A`; border `#24314F`; text `#E8EEF8`; muted text `#9FB0CC`; accent `#4C8DF6`; severity red `#E5484D`; warning orange `#F5A524`; **green `#30A46C` only for checks that actually passed**; skip/neutral gray `#6B7A99`.
- Typography: Inter via `next/font/google` (no new dependency), base 16 px, numbers tabular. Non-Latin text uses the system font stack fallback (`"Noto Sans Bengali", "Noto Sans", system-ui`); do not load extra fonts.
- Contrast at least 4.5:1 for body text. Visible focus rings. Every color-coded status also has an icon and a word (never color alone). `aria-live="polite"` on gate status changes. Respect `prefers-reduced-motion`.
- Responsive down to 375 px wide. The Studio stacks vertically on phones.

### 16.2 Overview (`/`)
- Title, `COPY.tagline`, two buttons: "Open the Hurricane Ida replay" (demo alert) and "See live alerts."
- Three short cards: "Who is left out" (demo impact headline numbers with ranges), "What we check" (list of rule checks and model checks), "How often we miss" (headline numbers from metrics, or "Not yet measured").
- If `/api/gap-summary` exists (A-014): "Right now, inside active NWS warnings: about N people with potential language-access needs speak a language other than English or Spanish (estimate, {level})."
- `COPY.neverSends` and the operational split sentence.

### 16.3 Alerts list (`/alerts`)
- Pinned demo card first, labeled DEMO DATA, "Hurricane Ida replay: NYC Flash Flood Emergency, Sept 1, 2021."
- Each alert card: event, severity pill, area, expires (relative and absolute), geometry source badge (polygon, zones, none), impact availability badge, WEA-type badge.
- Toggles: "Phone-alert types only" (default on), severity filter. Empty state: "No active alerts of these types right now. Open the Ida replay or turn off the filter."
- Last updated time; STALE and OFFLINE banners.

### 16.4 Alert page (`/alerts/[id]`)
- Header: event, area, sent, expires, DataModeBadge, `demoNote` if demo, link to the NWS source.
- Left: map (16.6). Right: impact panel:
  - Big number: "≈ {lepOtherThanSpanish} people (range {low} to {high}) with potential language-access needs speak a language other than English or Spanish."
  - Line: "{lepSpanish} speak Spanish (phone alerts are currently issued in English and Spanish)."
  - Template gap: "{templateGapShare as %} of them speak a language with no FCC template, even after 2028."
  - Households (if present): "{limitedEnglishHouseholds} households where no one 14 or older speaks English very well."
  - `COPY.impactDisclaimer`, `tableUsed`, `dataVintage`, warnings.
  - Ranked language table: name, estimate (range), flags (Spanish: "carried by phone alerts"; FCC template: "template from June 2028"; no template: highlighted), support badge, and "Write alert in {language}" (enabled only when `supportedByLastMile`).
- Source text panel: the English `composeSource`, `sourceTextOrigin`, and the full description collapsed.
- Incident timeline (NEXT, part of B-013 if time): a vertical list of what happened in this session for this alert (impact computed, compose attempts, checks, exports) from the Zustand store.

### 16.5 Translation Studio (`/alerts/[id]/studio?lang=bn&format=wea360`)

#### 16.5.1 Controls
- Language select (supported languages, sorted by estimate in this polygon), format tabs (360 "standard", 90 "stress test", SMS, Radio, Flyer; tabs for formats not yet built show PlannedTag), translator select (AI translator; FCC official template when available).
- "Generate and check" button. In demo mode it loads the precomputed result and labels it "Precomputed on {date} with {models}."
- `COPY.charLimitNote` under the tabs.

#### 16.5.2 Candidate editor, budget bar and phone preview
- Editable textarea with the candidate. Any edit: status becomes "Not checked (edited)", the token is discarded, Export disables, and a "Check this text" button appears (calls `/api/verify`).
- Budget bar: measured vs limit, from `countText` in the browser; turns orange above 90% and red when over.
- Phone preview: a simple phone-screen frame showing exactly what fits (`truncateToLimit`); the cut-off part shown after a red line, struck through, with the caption "A phone would cut this off."
- Encoding note: "Needs Unicode (UCS-2): SMS holds 70 characters per segment instead of 160."
- Trim report (when present): "Kept: protective action, hazard, location... Dropped: context."

#### 16.5.3 Verification Center
- Status pill (`COPY.statusLabels`), text hash (first 12 characters), model ids.
- Check rows grouped by layer: Source, Rules (no AI), AI check (separate model, never saw the original), Export. Each row: icon, label, status word, reason; expandable `detail`.
- Side by side: original English | candidate | back-translation (English, machine). Highlight in the back-translation any fact listed as mismatched.
- Attempts list (if more than one): each attempt's text and its failed checks, so judges see the retry loop working.
- Toggle "Naive vs. verified" (B-007).
- Support badge for the language with its tooltip.

#### 16.5.4 Export panel
- Visible only when status is "Passed automated checks" and the text is unedited.
- Reviewer: Approve / Reject radio, note (max 500 characters), and the five `COPY.reviewerChecklist` items as checkboxes (UI only; the human ticks them).
- Demo only: switch "Simulate NWS cancellation" with `COPY.simulatedLabel`.
- "Prepare export" calls `/api/export`. Shows the returned `body` in a monospace block, "Copy," "Download .txt" (`lastmile-<alert>-<lang>-<format>.txt`), "Download verification record (.json)". On block: the reason in red, nothing to copy.

### 16.6 Map
- MapLibre GL JS with the free OpenFreeMap style `https://tiles.openfreemap.org/styles/liberty` (no key). If it fails to load within 5 seconds, fall back to OpenStreetMap raster tiles `https://tile.openstreetmap.org/{z}/{x}/{y}.png` with attribution "© OpenStreetMap contributors." Keep the attribution control visible. Light, demo-level usage only.
- Layers: alert polygon (outline red, fill red 10%); intersected units from `/api/impact/units` shaded by `lepShare` in 5 steps of a single blue ramp with a legend; hover/click popup: tract name, estimate with range, fraction inside the warning.
- Fit bounds to the polygon on load. Keyboard: the map is not required for any action (all data is also in the panel).

### 16.7 Data mode badge
- Always visible in the top bar: LIVE DATA (blue), DEMO DATA (amber), STALE DATA (orange, with age), OFFLINE (gray), SIMULATION (purple). Tooltip explains each.

### 16.8 Honesty Center (`/honesty`)
- Section "What we measured": per language, a card with the support badge and:
  - "Caught {k} of {n} seeded errors ({rate}%, 95% CI {low} to {high}%)."
  - "Missed {n-k}." (each miss listed below, with the text and note).
  - "Wrongly blocked {k} of {n} clean translations ({rate}%, 95% CI)."
  - "Needs human review: {needsHumanCount}."
  - Answer key line ("Official FCC human translations" or "Machine translations that passed our checks, not professionally reviewed").
- Chart (Recharts): per corruption type, full gate vs rules-only catch rate with interval whiskers.
- Section "What this cannot do": `COPY.limitations`.
- Section "How it works": method copy from `content/copy/method.md`.
- Section "Who else works on this": table from `content/copy/competitors.md`.
- Section "Sources": `content/SOURCES.md`.
- Run metadata: run date, git sha, model ids.

### 16.9 Break-it page (`/check`)
- Explain: "Paste or edit any translation and see whether our checks catch the problem. Try removing a 'do not' or flipping a direction."
- Source: choose the demo alert (default) or paste English alert text. Language select. Format select. Candidate textarea prefilled with the demo's passing text.
- "Check it" calls `/api/verify`. Shows the Verification Center for the result.
- Rate-limit message when the server returns 429. Model checks unavailable message when skipped.
- Note: "Nothing you type here is stored." (Make sure nothing is stored or logged beyond normal server logs; do not log candidate text.)

### 16.10 Preparedness Mode (`/prepare`, NEXT, first to cut)
- SIMULATION badge. Map with click-to-add vertices (custom code, no draw library), double-click or "Close shape" to finish, "Clear."
- Calls `/api/impact` with `{ geometry, mode: "simulation" }`; shows the impact panel.
- Gap flag: if the top no-template language estimate exceeds `PREPARE_GAP_THRESHOLD` (constant in `src/features/prepare/config.ts`, default 500 people, shown in the UI), show "Language gap: {language} speakers have no FCC template. Prepare checked messages for this area before the next storm."
- Sample warning picker: filled English FCC templates (flash flood warning, tornado warning) with LOCATION "Drawn area"; "Compose and check" calls `/api/compose` with `sourceText` and `mode: "simulation"`. Export is not offered ("Simulation drafts cannot be exported").
- Operational note: "For fast-onset alerts like tornadoes, prepare and check messages here before the event."

### 16.11 Planned page (`/planned`)
List with PlannedTag, one line each, no buttons: SourceGuard (check the short phone text against the full warning before translating); second back-translator from a different AI vendor; translation memory; roles, comments and multi-agency review; delivery and acknowledgement tracking; after-action reports; overlapping-alert comparison; age and disability measures; tract uncertainty map; alert-type × language coverage matrix; HumanReadback comprehension testing with native readers at scale; design studio for flyers; email, web banner and social exports; template library and drills for Preparedness Mode; translator scoreboard across vendors.

---

## 17. Timeline and checkpoints (ET)

| Time | Lane A | Lane B | Research | Checkpoint |
|---|---|---|---|---|
| 11:30 to 11:35 PM | Humans set up (RUNBOOK) | Humans set up | Start R-001, R-003 | |
| 11:35 PM | A-000 | B-000 | | |
| 11:55 PM | A-001 | B-001 | | **C0** scaffold (tag `c0-scaffold`) |
| 12:30 AM | A-002 | B-001, B-002 | | **C1** contracts frozen, stubs deployed (tag `c1-stubs`) |
| 1:00 AM | A-004 | B-003 | R-003 continues | |
| 1:35 AM | A-005 | B-004 | R-001 done by 2:00 | |
| 2:35 AM | A-006 | B-004, B-005 | R-003 done 2:30; R-004, R-005 | |
| 3:10 AM | A-007 | B-005 | R-002 decide demo language | **C2** real demo alert + impact (tag `c2-data`) |
| 3:25 AM | A-008 | B-006 | R-004, R-005 done 3:30 | |
| 4:25 AM | A-009 | B-006, B-007 | Sleep shift 1 | |
| 5:10 AM | A-010 | B-007 | | |
| 5:50 AM | A-011 | B-008 | R-006, R-007 | **C3** gate live (tag `c3-gate`) |
| 6:30 AM | A-012 | B-009 | | |
| 7:00 AM | A-013 | B-009, B-010 | Sleep shift 2 | |
| 7:30 AM | A-017 | B-011 | R-008 script | **C4** core flow on production (tag `c4-core`) |
| 8:15 AM | A-018 bugs, A-016 | B-011, B-012 | **R-010 judge test** | **C5** judge test |
| 9:00 AM | A-014, A-015 | B-013, B-014, B-015 | R-011 optional | |
| **10:00 AM** | Freeze | Freeze, B-016 README | | **C6** freeze (tag `c6-freeze`) |
| 10:00 to 11:15 AM | Bug fixes only | Bug fixes only | R-008 record and upload | |
| 11:15 AM to 12:15 PM | Support | Support | R-009 submission text; final incognito test | |
| **12:30 PM** | | | **Submit the form** | Buffer until 1:00 PM |

Engineers: sleep in shifts only while your agent is on a long, low-risk task (A-005 data build, B-009 harness run), and never both at once.

---

## 18. Testing requirements

### 18.1 Unit tests (Vitest)
- Lane A: contracts and fixtures (A-001), limits (section 10 list), impact (section 9 list), rule checks and must-fail cases (11.6), model layer with mocked SDK, tokens (13.1), currency (13.2), export refusals (13.3), budget guard.
- Lane B: NWS parsing with saved samples, FCC parsing, every corruption type, Wilson math, badge rule, client schema validation.

### 18.2 Rules
- `pnpm check` green before every push.
- No network calls in unit tests (mock `fetch`; smoke tests that need keys use `skipIf`).
- Snapshot tests are not allowed for the gate (they hide meaning changes); assert statuses and reasons explicitly.

### 18.3 End-to-end (Playwright, B-014)
1. Overview loads; DEMO DATA badge visible.
2. Open the Ida replay; map canvas present; impact numbers visible with "range"; disclaimer visible.
3. Open the Studio for the demo language, 360; precomputed result loads; status "Passed automated checks" (or the honest precomputed status; the test asserts whatever `data/demo/compose` says).
4. Naive vs. verified: the seeded text shows "Failed: export blocked" and a negation reason.
5. Edit one character in the passing text: status becomes "Not checked (edited)" and Export is disabled.
6. Export (approve): body starts with `COPY.exportHeader`.
7. Simulate cancellation: export blocked with the simulated label.
8. Honesty Center shows numbers or "Not yet measured."
9. Repeat steps 1 to 3 at phone viewport.

### 18.4 Manual judge test (R-010) checklist
Logged out, two devices, production URL: every page loads in under 5 seconds; no console errors; no dead buttons; every number has a label and a source; every limitation visible inside the flow; Break-it catches a removed negation; the 90-character stress test shows the phone cutoff; video-critical path rehearsed twice.

---

## 19. Deployment

### 19.1 Vercel
- One Vercel project linked to the GitHub repo, production branch `main`. Framework preset Next.js. Node.js version: the current LTS Vercel offers.
- Lane branches are local only, so only `main` deploys.
- Function settings: Node runtime for all API routes; `maxDuration = 60` on compose, verify, export, impact (if the plan caps lower, keep compose under the cap by reducing attempts to 2 and log it).
- Confirm `data/**` and `content/**` are included in the serverless bundle (`outputFileTracingIncludes`); test `/api/impact` on production right after C2.

### 19.2 Environment variables (`.env.example`)

| Name | Required | Purpose |
|---|---|---|
| `ANTHROPIC_API_KEY` | For live generation and model checks | **API key from the Anthropic Console (separate from the Claude Max subscriptions used for coding).** Server only |
| `ANTHROPIC_MODEL` | No | Generator model id (default `claude-sonnet-5-5`) |
| `ANTHROPIC_VERIFIER_MODEL` | No | Verifier and extractor model id (default `claude-opus-5-5`); different from the generator |
| `VERIFY_SIGNING_SECRET` | Yes | 32+ random bytes, base64. Signs verification tokens |
| `NWS_USER_AGENT` | Yes | `(LastMile hackathon, team-email@example.com)` |
| `CENSUS_API_KEY` | No | Optional; raises Census API limits for the build scripts |
| `LIVE_GENERATION` | No | `on` or `off` (default `off` on production until the team decides) |
| `MODEL_CHECKS` | No | `on` or `off` (default `on`) |
| `DAILY_MODEL_CALL_CAP` | No | Default 300 |
| `NEXT_PUBLIC_DEFAULT_MODE` | No | `demo` or `live` (default `demo`) |
| `E2E_BASE_URL` | No | For Playwright against production |

### 19.3 Before freeze
- Production shows `stubs: false` at `/api/health`.
- `LIVE_GENERATION` decision made by the team lead (cost vs. judges testing live); either way the demo flow works.
- Anthropic Console monthly spend limit set (RUNBOOK).

---

## 20. Submission, video and copy drafts

### 20.1 Connection to "After the headlines" (two sentences max)

> After Hurricane Ida in 2021, New York's flash flood alerts went out only in English and Spanish, and the Attorney General reported that most of the 18 people who died in New York had limited English or Spanish; the story faded, and phone alerts are still issued in English and Spanish, with the FCC's 13-language templates not required until June 2028. Last Mile checks that a translated alert keeps its life-saving instruction, including every "do not," inside phone-alert limits, for the languages people in the warning area actually speak.

### 20.2 Description draft (R-009 finalizes; fill [brackets] from the metrics file; must stay under 2,000 characters; count it)

> During Hurricane Ida, New York's flood alerts went out only in English and Spanish. The NY Attorney General reported that most of the 18 people who died in New York had limited English or Spanish. Phone alerts still work that way, and the FCC's translated templates (18 alert types, 13 languages) are not required on phones until June 2028. Machine translation of weather products exists, but we found no free tool that checks whether a translated alert kept its meaning inside phone-alert character limits. A dropped "do not" can tell someone to drive into a flood.
>
> Last Mile is that check. It loads an NWS alert, overlays the warning area on Census tracts to estimate how many people there have potential language-access needs and which languages they speak, and composes the alert in those languages within the 360-character phone-alert limit (and the stricter 90-character legacy limit). Every message must pass a gate before a human can export it: rule-based checks with no AI (length, numbers, times, places, sourced "do not" words, direction opposites, required items per alert type) and an independent back-translation by a separate model that never sees the original. Export is re-checked on the server and blocked if the alert was updated, cancelled or expired. Last Mile never sends alerts.
>
> We tested the gate on seeded errors, using the FCC's official human Vietnamese translations as the answer key. It caught [k] of [n] ([low] to [high]% at 95% confidence), missed [m], and wrongly blocked [f] of [c] clean texts. Results for [demo language] use machine translations that passed our checks. Population figures are estimates with margins of error.

### 20.3 Video script (2:00 hard stop; target 1:50)

| Time | Screen | Narration |
|---|---|---|
| 0:00 to 0:18 | Overview, then the Ida replay map | "September 1, 2021. Hurricane Ida floods New York. The warnings go out in English and Spanish. The New York Attorney General later reports that most of the 18 people who died in New York had limited English or Spanish. The story faded. Phone alerts still work the same way." |
| 0:18 to 0:32 | Impact panel | "Last Mile takes that real warning and estimates who inside it may not be reached: about [N] people with potential language-access needs speak something other than English or Spanish, and [X]% of them speak a language with no FCC template, even after 2028." |
| 0:32 to 0:45 | Prior art (Honesty Center competitors table, briefly) | "Translation tools exist. The weather service uses AI translation, and FCC templates arrive in 2028 for 13 languages. What we couldn't find is a free tool that checks the translation kept the instruction." |
| 0:45 to 1:15 | Studio: Bengali 360, Verification Center, then naive vs. verified, then the 90 stress test | "Here is the alert in Bengali, inside the 360-character phone limit. Rule checks with no AI, then a second model that never saw the original translates it back. Now a seeded error: the 'do not' is gone. Blocked, with the reason. And at the old 90-character limit, here is exactly what a phone would cut off." |
| 1:15 to 1:28 | Export, then simulated cancellation | "A human approves before anything leaves, with an unofficial-draft header. If the weather service cancels the alert, export is blocked." |
| 1:28 to 1:45 | Honesty Center | "On the FCC's own human translations, our checks caught [k] of [n] seeded errors, missed [m], and wrongly flagged [f] clean texts. Every miss is listed." |
| 1:45 to 1:55 | Limitations block | "It doesn't replace translators, it never sends alerts, and our numbers come from seeded errors, not real-world mistakes." |
| 1:55 to 2:00 | Logo | "Every character in an emergency alert has to count. Last Mile checks they still say 'do not.'" |

Record with narration over the screen (no face needed), 1080p, upload unlisted to YouTube, check the link logged out.

### 20.4 AI tools declaration (fill in)
"Built with Claude (Claude Fable 5.2 via T3 Code, two accounts) for coding; Claude for research and planning; the app itself uses the Anthropic API (models listed on the Honesty Center) for translation drafts and verification. [Add any others used.]"

### 20.5 Competitor table (for `content/copy/competitors.md`)

| Who | What they do | What they leave out |
|---|---|---|
| NWS + LILT AI translation | Translates selected NWS products into several languages; 30+ offices; websites and weather radio | No published check that the instruction survived; translations paused when the contract lapsed in April 2025 |
| FCC multilingual WEA templates | Official human translations, 18 alert types, 13 languages plus ASL | Required only from June 12, 2028; optional for agencies; fixed wording; phone's default language only |
| Futuri BEACON | AI translation with geo-targeting for languages officials choose | No published accuracy check or miss rate |
| Everbridge, AlertMedia | Machine translation in mass-notification tools | Translation only; no proof the action survived |
| Guidehouse research (2024) | Tested AI drafting of alerts within 90 and 360 character limits | Research, not a public tool; no translation verification |
| University of Illinois study (2026) | Peer-reviewed study of the NWS AI translation program | Research, not a checking tool |

---

## 21. Risks, fallbacks and the cut order

### 21.1 Top risks and fallbacks

| Risk | Fallback |
|---|---|
| IEM has no Ida polygon | 8.2 step 6 fallback alert; video script changes to that event |
| B16001 not at tract level | 8.3 split method, labeled |
| Census file too big for the function | Simplify more; limit to counties the demo polygon touches; log |
| No `ANTHROPIC_API_KEY` or no budget | Demo mode with precomputed results; model rows show "unavailable"; status `needs_human` for new checks; say so on the Honesty Center |
| Bengali content not sourced in time | Demo with Vietnamese as main language and say honestly that a template exists for it but only for 18 alert types, from 2028, on phones set to Vietnamese; Bengali marked "untested" |
| Gate misses a lot | Publish it. Add the misses list. Do not tune the gate on the test set without rerunning and logging |
| NWS API down | Demo snapshot; OFFLINE badge |
| Merge conflict | You touched a file you do not own: abort, move the change, write a REQUEST |
| A lane far behind | Humans re-split NEXT tasks between lanes only in non-overlapping folders, logged in both outboxes |

### 21.2 Cut order (cut from the top first)
1. B-018 read-aloud, B-017 template concordance
2. B-015 Preparedness Mode (show on the Planned page instead)
3. A-015 households
4. A-014 county fallback and gap summary
5. A-016 SMS, radio, flyer formats (keep 360 and 90)
6. B-012 Break-it page
7. A-017 FCC template translator

**Never cut:** the demo alert, impact panel, Studio with budget and phone preview, rule checks, model checks, naive vs. verified, export with UpdateLock, the harness numbers with misses and intervals, the Honesty Center, the limitations, the video.

---

## 22. Sources

- NY Attorney General, March 2022: https://ag.ny.gov/press-release/2022/attorney-general-james-calls-national-weather-service-increase-language
- NY Attorney General, 2025: https://ag.ny.gov/press-release/2025/attorney-general-james-demands-fcc-expand-multilingual-emergency-alerts
- GAO-26-107680: https://www.gao.gov/products/GAO-26-107680
- 47 CFR 10.430 (eCFR): https://www.ecfr.gov/current/title-47/part-10/subpart-D
- FCC 26-38 (proposal to retire 90-character WEA): https://docs.fcc.gov/public/attachments/FCC-26-38A1.pdf
- FCC DA 26-812 (comment dates): https://docs.fcc.gov/public/attachments/DA-26-812A1.pdf
- FCC multilingual WEA page: https://www.fcc.gov/multilingual-wireless-emergency-alerts
- FCC fillable templates: https://www.fcc.gov/sites/default/files/FillableAlertTemplates-WEA-MultilingualOrder.docx
- FCC DA 25-1078 (June 12, 2028 compliance): https://docs.fcc.gov/public/attachments/DA-25-1078A1.txt
- Federal Register 2024-07401 (2022 WEA counts): https://www.govinfo.gov/content/pkg/FR-2024-05-13/html/2024-07401.htm
- NWS + LILT (University of Illinois): https://news.illinois.edu/researchers-advance-first-of-its-kind-ai-tool-for-translating-life-saving-weather-warnings-across-the-us/
- "From binary to bilingual" (arXiv 2510.14369): https://www.arxiv.org/abs/2510.14369
- NWS translations paused (NBC News): https://www.nbcnews.com/news/us-news/national-weather-service-no-longer-translating-products-non-english-rcna200126
- Emergency manager survey (ACL 2026): https://aclanthology.org/2026.lt4cpr-1.6.pdf
- Futuri BEACON (EMS1): https://www.ems1.com/emergency-management/beacon-redefining-emergency-alerts-for-a-digital-world
- Vermont Everbridge notes: https://vem.vermont.gov/sites/demhs/files/documents/VT%20LASEC%20Working%20Group%20Meeting%20August%2023.pdf
- Guidehouse: https://guidehouse.com/insights/defense-and-security/2024/harnessing-ai-with-emergency-alerts-and-warnings
- NWS API: https://www.weather.gov/documentation/services-web-api
- Iowa Environmental Mesonet API: https://mesonet.agron.iastate.edu/api/
- Census API: https://api.census.gov/data.json ; tables B16001, C16001, B16002
- Census cartographic boundary files: https://www2.census.gov/geo/tiger/
- OpenFreeMap: https://openfreemap.org ; OpenStreetMap tile usage policy: https://operations.osmfoundation.org/policies/tiles/
