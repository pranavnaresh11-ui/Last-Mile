# UI redesign: decisions and shared-component guide

Branch: `ui/redesign`. This file is the contract between the foundation (shell, tokens, shared components,
route map, sample data) and the screen builders. Read it before building a screen.

The honesty rules in `AGENTS.md` section 7 and 8 still apply to every screen. Short version:
real data first; sample data only from `src/demo/**` and always under a visible DEMO DATA label; no pass
without a real server pass and token; "Passed automated checks", never certified, guaranteed or safe;
anything not measured says "Not measured yet".

---

## 1. Route map

All paths, nav labels and breadcrumbs live in `src/lib/routes.ts`. Use the `routes.*` builders for every
link; do not write path strings in components.

| Screen | Path | Builder | State on this branch |
|---|---|---|---|
| Overview | `/overview` | `routes.overview()` | Existing `OverviewView` (real data) inside the shell |
| Intelligence Map | `/map` | `routes.map({ incident, mode })` | Stub: `src/app/(app)/map/page.tsx` |
| Incident Command | `/incidents` | `routes.incidents({ mode })` | Existing `AlertsView` (live NWS feed and the Ida replay) |
| Incident workspace | `/incidents/[id]` | `routes.incident(id, { mode, tab })` | Existing `AlertView` (map, impact, language table) |
| Translation & Verification (index) | `/translate` | `routes.translateIndex()` | Stub: `src/app/(app)/translate/page.tsx` |
| Translation & Verification (workspace) | `/translate/[id]?lang=&format=&mode=` | `routes.translate(id, { lang, format, mode })` | Existing `StudioView` (compose, verify gate, export) |
| Design Studio | `/studio` | `routes.studio({ incident, lang })` | Stub: `src/app/(app)/studio/page.tsx` |
| Preparedness | `/prepare` | `routes.prepare()` | Existing `PrepareView` |
| Analytics & Testing | `/analytics` | `routes.analytics()` | Existing `HonestyView` (real metrics or "Not measured yet") |
| Break it (seeded test) | `/analytics/check` | `routes.breakIt()` | Existing `CheckView` |
| Organization | `/organization` | `routes.organization()` | Stub: `src/app/(app)/organization/page.tsx` |
| Settings | `/settings` | `routes.settings()` | Stub: `src/app/(app)/settings/page.tsx` |
| Planned | `/planned` | `routes.planned()` | Existing list, linked from the profile menu and search |

Redirects (page-level `redirect()`, HTTP 307, query string carried by `carryQuery`):

| Old path | New path |
|---|---|
| `/` | `/overview` |
| `/alerts` | `/incidents` |
| `/alerts/[id]` | `/incidents/[id]` |
| `/alerts/[id]/studio` | `/translate/[id]` |
| `/check` | `/analytics/check` |
| `/honesty` | `/analytics` |

The redirect pages are `src/app/page.tsx`, `src/app/alerts/**`, `src/app/check/page.tsx`,
`src/app/honesty/page.tsx`. Do not delete them. `tests/ui/routes.test.ts` and `tests/e2e/shell.spec.ts`
check that every old path still redirects and every nav target has a page.

File layout: `src/app/layout.tsx` holds only fonts and providers. `src/app/(app)/layout.tsx` wraps every
screen in `AppShell`. New screens go under `src/app/(app)/<route>/page.tsx`.

## 2. How to build a screen

```tsx
// src/app/(app)/organization/page.tsx  (server component)
export const metadata: Metadata = { title: "Organization" }; // the root layout adds " · Last Mile"
export default function Page() { return <OrganizationView />; }

// the view
<>
  <PageHeader title="Organization" description="…" badges={<DemoBadge />} actions={<Button size="sm">…</Button>} />
  <PageBody>…panels…</PageBody>
</>
```

- `PageHeader` renders the page's only `h1`. The shell renders no headings, so start sections at `h2`
  (`PanelHeader` and `Section` default to `h2`; pass `as="h3"` when nested).
- `<main id="main">` is the scroll container (the shell is `h-dvh`). For a full-height screen (map, editor)
  wrap the screen in `<Page fill>` and give the inner area `min-h-0 flex-1`.
- Breadcrumbs come from the pathname. For a dynamic segment call `usePageCrumb("Human title")`
  (`src/hooks/usePageCrumb.ts`).
- One or two compact page actions can go in the top bar with `<TopBarActions>`
  (`src/components/shell/TopBarActions.tsx`). The slot is hidden on phones: keep essential actions in the
  `PageHeader` too.
- When a person opens an incident, call `useShellStore.getState().setCurrentIncident({ id, title, area, dataMode })`
  so the sidebar and the command menu follow (`AlertView` already does).
- Set the data-mode badge with `useDataModeStore().setMode(...)` exactly as the existing views do.
- Replace a stub page by deleting its `ScreenStub` and rendering your view. Keep the page title.

## 3. Design tokens (`src/app/globals.css`)

Dark is the product theme (`<html class="dark">`). Use these utilities; do not write hex values in components
(the map theme file is the one exception, because MapLibre paint needs literal colors).

| Token | Value | Utilities | Use |
|---|---|---|---|
| Deep Obsidian | `#09090B` | `bg-canvas` | Page background, map surround |
| Charcoal Slate | `#121215` | `bg-panel` | Panels, sidebar, popovers |
| Graphite | `#1C1C21` | `bg-well` | Inputs, wells, hover and selected rows |
| Ash Hairline | `#27272A` | `border-hairline` | Every border and divider |
| Off-White | `#FAFAFA` | `text-ink` | Primary text |
| Muted Steel | `#A1A1AA` | `text-steel` | Secondary text, labels |
| Emergency Crimson | `#EF4444` | `text-crimson`, `border-crimson`, `bg-crimson` | Failures, emergencies, critical |
| Blood Glow | `rgba(239,68,68,0.14)` | `bg-glow` | Background behind a critical row |
| Signal Orange | `#F97316` | `bg-signal`, `text-signal`, `bg-primary` | Primary action, DEMO DATA, active nav marker |
| Hazard Amber | `#F59E0B` | `text-hazard`, `border-hazard` | Warnings, could-not-run, stale, pending |
| Sage | `#10B981` | `text-sage`, `border-sage` | Only for a real "Passed automated checks" and a human approval |

No lime, cyan, teal, lavender or purple. Status is never color alone: every status has an icon and a word.

Type: Inter (`font-sans`) for text; Geist Mono (`font-mono`, or the `.mono` class, which also sets tabular
figures) for ids, hashes, timestamps, coordinates, character counts and any number in a table. `.tabular`
for tabular figures in Inter. `.eyebrow` for small uppercase group labels. Body is 14px; dense UI text is
`text-[0.8125rem]`; captions are `text-xs` or `text-[0.6875rem]`.

Shape and motion: radius 8px (`rounded-md`/`rounded-lg`) for controls, 12px (`rounded-xl`) for panels; one
hairline border instead of shadows; `shadow-float` only for popovers and map controls, `shadow-modal` for
dialogs. Transitions are 150 to 180ms (`duration-fast`, `duration-base`, `ease-lm`) and are switched off by
`prefers-reduced-motion`.

Layout: sidebar 240px (52px collapsed), top bar 48px, `max-w-content` (80rem) for dashboards, `max-w-reading`
for prose, `max-w-inspector` for side panels. Z-index utilities: `z-map` < `z-sticky` < `z-shell` < `z-overlay`.

The older `lm-*` tokens (`text-lm-accent`, `border-lm-demo`…) still work and now point at the new palette, so
existing views look right. New code should use the names in the table.

## 4. Component inventory

Shell (`src/components/shell/`) — screens normally do not import these, except `TopBarActions`.

| File | What it is |
|---|---|
| `AppShell.tsx` | Frame: skip link, sidebar (drawer on phones), top bar, `<main id="main">`, status strip. Global keys: Cmd/Ctrl+K, `[`, `?`, `G` then a letter |
| `Sidebar.tsx` | Org switcher (DEMO DATA), quick-create menu, search trigger, nine nav links (tooltips when collapsed), current-incident card, profile and notifications |
| `TopBar.tsx` | Sidebar toggle, breadcrumbs, `#topbar-actions` slot, search button, `DataModeBadge` |
| `CommandMenu.tsx`, `commandItems.ts` | Command search. Real: screens, the Ida replay, live NWS alerts (`/api/alerts?mode=live`), languages and message workspaces (`/api/languages`). Sample people and organizations only in groups labeled DEMO DATA. To make a new entity searchable, add it in `buildCommandItems` |
| `NotificationCenter.tsx`, `notices.ts` | "System" = real notices from `/api/health` and the feed state. "Team" = `DEMO_NOTIFICATIONS`, labeled DEMO DATA |
| `UserMenu.tsx` | Sample user (labeled), links to Settings, Organization, shortcuts, Planned. No sign-out: there are no accounts |
| `StatusBar.tsx` | The never-sends line on every screen, plus data vintage, contract version and build from `/api/health` |
| `ShortcutsDialog.tsx` | The shortcuts the shell really handles |
| `nav.ts` | Icon per nav item |

Page structure (`src/components/common/`)

| Component | File | Usage |
|---|---|---|
| `Page`, `PageBody`, `PageHeader`, `PageMeta` | `Page.tsx` | `PageHeader` = the h1, description, `badges`, `meta` (label/value pairs), `actions`. `PageBody width="content" \| "reading" \| "full"`. `Page fill` for full-height screens |
| `Panel`, `PanelHeader`, `PanelBody`, `PanelFooter`, `Section`, `DetailList`, `DetailRow` | `Panel.tsx` | The bordered surface for everything. `PanelBody flush` for tables. `DetailList` for label/value facts |
| `MetricTile`, `MetricStrip` | `MetricTile.tsx` | KPI tile. `state="not_measured"` renders "Not measured yet"; `"loading"` a skeleton; `"error"` "Could not load". Never pass a made-up `value`: no data means `not_measured` |
| `StatusBadge`, `StatusIcon`, `STATUS_META` | `StatusBadge.tsx` | One vocabulary: `pass, fail, warn, could_not_run, skipped, not_checked, pending, approved, rejected, changes_requested, blocked, draft, stale, demo, live, offline, simulation, info`. `variant="inline"` for table cells |
| `DemoBadge` | `DemoBadge.tsx` | The DEMO DATA label. Required next to anything from `src/demo/**` |
| `DataModeBadge` | `DataModeBadge.tsx` | LIVE DATA / DEMO DATA / STALE DATA / OFFLINE / SIMULATION for the data on screen (unchanged semantics; the shell shows it in the top bar) |
| `Timeline` | `Timeline.tsx` | Vertical event rail. `demo: true` on an entry adds the label |
| `EmptyState`, `ErrorState`, `LoadingRows`, `LoadingLines` | same names | Every list needs all three states. `ErrorState` takes the caught error and prints the server's reason |
| `ScreenStub` | `ScreenStub.tsx` | Honest "being built" screen. Delete from a page when the screen is real |
| `SearchInput`, `SegmentedControl` | same names | Controlled search box with clear; radio-style segmented choice |
| `Avatar`, `AvatarStack` | `Avatar.tsx` | Initials tiles (sample people) |
| `EstimateText`, `LimitationNote`, `SourceLink`, `StatusPill`, `PlannedTag`, `ModelName` | existing | Unchanged. `EstimateText` prints an estimate with its range: use it for every population figure |

Data, messages, forms, maps

| Component | File | Usage |
|---|---|---|
| `DataTable`, `dataTableColumns<T>()` | `src/components/data/DataTable.tsx` | TanStack Table v9. Sorting (`aria-sort`), search, pagination, row click and selection, expandable rows, loading and empty states. Column `meta: { align: "right", mono: true }` for numbers. Keep `columns` at module scope and `data` stable |
| `MessagePreview` | `src/components/message/MessagePreview.tsx` | Phone-style preview. `lang` is required for translated text; always shows UNOFFICIAL DRAFT (or SIMULATED) |
| `CharCounter`, `counterTone` | `src/components/message/CharCounter.tsx` | Used / limit in Geist Mono with a word when near or over. Pass the server's `charCount` when you have it |
| `VerificationRow`, `VerificationList` | `src/components/message/VerificationRow.tsx` | One gate check. Map a contract `CheckResult` with `couldNotRun` and `rowWord` from `src/features/verification/logic.ts`. A could-not-run row is never a pass |
| `Field`, `fieldAria` | `src/components/form/Field.tsx` | Label, hint and error wiring for inputs (works with react-hook-form `register`) |
| `BaseMap`, `GeoJsonLayer`, `useBaseMap` | `src/components/map/BaseMap.tsx` | The MapLibre map: dark basemap, worker, resize, raster fallback, attribution. Layers are children; they re-add themselves after a basemap switch |
| `MapControls`, `MapControlGroup`, `MapControlButton`, `MapZoomControls`, `MapFullscreenButton`, `MapPanel`, `MapLayerList`, `MapBasemapList`, `MapLegend` | `src/components/map/MapControls.tsx` | Floating map chrome. An unavailable layer stays listed with `disabledReason`; it is never faked |
| `MAP_COLORS`, `WARNING_PAINT`, `SIMULATION_PAINT`, `SEQUENTIAL_RAMP`, `BASEMAPS` | `src/components/map/theme.ts` | Map colors. Warning areas are crimson; simulated areas are dashed off-white; the sequential ramp is one orange hue from dark to light |
| `imagesToPdf`, `dataUrlToBytes` | `src/lib/client/pdf.ts` | Dependency-free PDF from JPEG pages (canvas export). Pages are images: offer the text export next to it |

Primitives (`src/components/ui/`, shadcn on Base UI): `button, input, textarea, select, checkbox, switch,
tabs, dialog, sheet, popover, dropdown-menu (with DropdownMenuLinkItem), tooltip, table, badge, card, alert,
progress, skeleton, separator, scroll-area, toggle, toggle-group, label, kbd, sonner`. Toasts: `import { toast } from "sonner"`
(the `Toaster` is mounted in `Providers`). Compose triggers with the Base UI `render` prop, not `asChild`.
`cn` comes from the `"cn"` package.

State and data

| What | Where |
|---|---|
| Real API hooks (`useAlerts, useAlert, useAlertStatus, useImpact, useImpactUnits, useGapSummary, useLanguages, useHealth, useCompose, useVerify, useExport`, `queryKeys`) | `src/hooks/api.ts` (client in `src/lib/client/api.ts`; every response is zod-validated) |
| Shell state (sidebar, command menu, org, current incident, read notifications, crumb override) | `src/stores/shell.ts` (`useShellStore`; preferences persist in localStorage under `last-mile-shell`) |
| Data mode on screen | `src/stores/dataMode.ts` |
| Server-side loaders for metrics, content and FCC templates | `src/features/honesty/loadMetrics.ts`, `src/features/support/**`, `src/core/fcc/**` |

## 5. Sample data (`src/demo/**`)

`src/demo/types.ts`, `organization.ts`, `workflow.ts`, re-exported from `@/demo`.

- What is sample: two fictional organizations, seven fictional people (addresses on `example.org`), roles and
  permissions, two review assignments, three team notifications, four activity entries.
- What is never sample: alerts, polygons, populations, languages, check results, tokens, exports, metrics.
  The only incident the sample data points at is the real, archived Hurricane Ida warning (already labeled
  DEMO DATA as a historical replay).
- Rules, enforced by `tests/ui/demo-data.test.ts`: no sample record states a check result, a count or a
  delivery; review assignments start `pending`; `src/core`, `src/contracts`, `src/app/api`, `src/hooks` and
  `src/lib/client` never import `@/demo`.
- Every place sample data is rendered shows `<DemoBadge />` (on the group heading or on the row).
- Interactions on sample data (approve, assign, mark read) live in client state only and must say so. A
  human approval must be tied to the exact text hash it was given for, and cleared when the text changes.

## 6. Dependencies

Added on this branch (all MIT):

| Package | Version | Why |
|---|---|---|
| `@tanstack/react-table` | 9.3.1 | Headless table logic (sorting, filtering, pagination, expansion) under `DataTable`. Small, no styles, already the TanStack family used for queries |
| `konva`, `react-konva` | 10.14.0, 19.3.2 | Design Studio canvas. Declarative scene from React state, so undo/redo and saving a project as JSON are plain state operations; `react-konva` 19 supports React 19. Load the canvas with `next/dynamic` and `ssr: false` |
| `react-hook-form`, `@hookform/resolvers` | 7.93.0, 7.0.15 | Forms in Organization and Settings, validated with the zod already in the repo |

Looked at and not added:

| Candidate | Decision |
|---|---|
| deck.gl 9 (MIT) | Not needed. The map shows a few thousand tract polygons, which MapLibre's own fill, line, circle and heatmap layers draw directly. One renderer, one set of layer ids |
| react-map-gl (MIT) | Not added. The repo already drives MapLibre directly; `BaseMap` and `GeoJsonLayer` cover the same need in about 250 lines |
| fabric 7 (MIT) | Rejected for the studio: imperative object model (harder undo/redo and persistence), and its Node entry wants `jsdom`/`canvas` |
| cmdk (MIT) | Not added. The command menu is a combobox and listbox on the existing Base UI dialog |
| `geist` font package | Not added. Geist Mono loads through `next/font/google` |
| jspdf / pdf-lib | Not added. `src/lib/client/pdf.ts` writes image pages to a PDF in about 100 lines, with a unit test |

pnpm reported an optional "skills" build step for `@tanstack/react-table` awaiting approval. It was not approved
and is not needed.

Basemaps (no API key; attribution is shown on the map). Checked during this work: each style URL answers
HTTP 200 without a key. The licence terms below are from memory of the providers' public pages and were not
re-read here: confirm them before any deployment beyond the hackathon demo.

| Id | Style | Terms |
|---|---|---|
| `dark` (default) | CARTO Dark Matter GL style, `basemaps.cartocdn.com` | © OpenStreetMap contributors © CARTO. CARTO describes its free basemaps as for non-commercial use within limits: check the terms before any commercial deployment |
| `dark-open` | OpenFreeMap `dark` | © OpenStreetMap contributors, OpenMapTiles. Offered as a free public instance |
| `streets` | OpenFreeMap `liberty` | Same. The style the app used before the redesign |
| fallback | OpenStreetMap raster tiles | Used only when a vector style has not loaded after 5 seconds; a note says so |

## 7. Accessibility checklist for every screen

One `h1` (from `PageHeader`); no skipped heading levels; every button and link has a name; visible focus
(global focus ring, do not remove outlines); `lang` on translated text (`lang="bn"`, `lang="vi"`); status has
an icon and a word; tables have a label; maps are `aria-hidden` and every number on a map is also in a panel
or table; nothing scrolls sideways at 390px; motion respects `prefers-reduced-motion`.
`tests/e2e/a11y.spec.ts` checks the basics on every route: add your route to its `PAGES` list if it is new.

## 8. Known gaps left for the screen builders

- `/map`, `/translate` (index), `/studio`, `/organization`, `/settings` are stubs.
- Existing views keep their old headings ("Last Mile", "Alerts", "Translation Studio", "Honesty Center",
  "Break it") and their own header markup; they have not been moved to `PageHeader` yet. Tests assert some
  of those headings, so change the test with the heading.
- Quick-create and the org switcher only navigate or change local state. There are no accounts, no server
  persistence for sample workflow, and the UI says so.
- The initial `src/demo/**`, `src/lib/routes.ts`, `src/stores/shell.ts` and token work were started in an
  earlier foundation attempt and finished here.
