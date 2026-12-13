/**
 * The route map: one place for every path, nav label and breadcrumb.
 * Screens and links use the builders here, never string literals, so a rename is one edit.
 *
 * Old paths stay as redirects in src/app (see LEGACY_REDIRECTS and docs/design/ui-decisions.md):
 *   /                      -> /overview
 *   /alerts                -> /incidents
 *   /alerts/[id]           -> /incidents/[id]
 *   /alerts/[id]/studio    -> /translate/[id]
 *   /check                 -> /translate/check
 *   /honesty               -> /analytics
 * Query strings (mode, lang, format) are carried across every redirect.
 */
export const DEMO_INCIDENT_ID = "demo-ida-nyc-2021";

type Query = Record<string, string | null | undefined>;

function withQuery(path: string, query?: Query): string {
  if (!query) return path;
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) if (v) p.set(k, v);
  const s = p.toString();
  return s ? `${path}?${s}` : path;
}

export const routes = {
  home: () => "/",
  overview: () => "/overview",
  map: (q?: { incident?: string; mode?: string }) => withQuery("/map", q),
  incidents: (q?: { mode?: string }) => withQuery("/incidents", q),
  incident: (id: string, q?: { mode?: string; tab?: string }) => withQuery(`/incidents/${encodeURIComponent(id)}`, q),
  translateIndex: (q?: { incident?: string }) => withQuery("/translate", q),
  translate: (id: string, q?: { lang?: string; format?: string; mode?: string }) =>
    withQuery(`/translate/${encodeURIComponent(id)}`, q),
  /** Translation & verification, "check any translation" mode (absorbs the old /check page). */
  check: (q?: { lang?: string; format?: string }) => withQuery("/translate/check", q),
  flyer: (id: string, q?: { mode?: string; lang?: string }) => withQuery(`/translate/${encodeURIComponent(id)}/flyer`, q),
  studio: (q?: { incident?: string; lang?: string }) => withQuery("/studio", q),
  prepare: () => "/prepare",
  library: () => "/prepare/library",
  drills: () => "/prepare/drills",
  analytics: () => "/analytics",
  breakIt: () => "/translate/check",
  coverage: () => "/coverage",
  scoreboard: () => "/scoreboard",
  report: () => "/report",
  review: () => "/review",
  memory: () => "/memory",
  readback: () => "/readback",
  organization: (q?: { tab?: string }) => withQuery("/organization", q),
  settings: (q?: { section?: string }) => withQuery("/settings", q),
  planned: () => "/planned",
} as const;

/** Old path -> new path, for the docs, the command menu and the redirect test. */
export const LEGACY_REDIRECTS: { from: string; to: string }[] = [
  { from: "/", to: "/overview" },
  { from: "/alerts", to: "/incidents" },
  { from: "/alerts/[id]", to: "/incidents/[id]" },
  { from: "/alerts/[id]/studio", to: "/translate/[id]" },
  { from: "/alerts/[id]/flyer", to: "/translate/[id]/flyer" },
  { from: "/check", to: "/translate/check" },
  { from: "/analytics/check", to: "/translate/check" },
  { from: "/honesty", to: "/analytics" },
];

/** Rebuilds a query string from Next's parsed searchParams so a redirect keeps mode, lang and format. */
export function carryQuery(path: string, searchParams: Record<string, string | string[] | undefined>): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(searchParams)) {
    if (typeof v === "string") p.set(k, v);
    else if (Array.isArray(v)) for (const item of v) p.append(k, item);
  }
  const s = p.toString();
  return s ? `${path}?${s}` : path;
}

export type NavKey =
  | "overview"
  | "map"
  | "incidents"
  | "translate"
  | "studio"
  | "prepare"
  | "analytics"
  | "organization"
  | "settings";

export interface NavItem {
  key: NavKey;
  label: string;
  /** Shorter label for the phone tab strip and breadcrumbs. */
  short: string;
  href: string;
  /** Path prefix that marks this item active. */
  match: string;
  group: "operate" | "plan" | "admin";
  /** Two-key "go to" shortcut: press G, then this key. */
  shortcut: string;
  description: string;
}

export const NAV_GROUPS: { key: NavItem["group"]; label: string }[] = [
  { key: "operate", label: "Operate" },
  { key: "plan", label: "Plan and measure" },
  { key: "admin", label: "Workspace" },
];

export const NAV_ITEMS: NavItem[] = [
  { key: "overview", label: "Overview", short: "Overview", href: "/overview", match: "/overview", group: "operate", shortcut: "o", description: "Operational summary" },
  { key: "map", label: "Intelligence Map", short: "Map", href: "/map", match: "/map", group: "operate", shortcut: "m", description: "Warning areas and who lives in them" },
  { key: "incidents", label: "Incident Command", short: "Incidents", href: "/incidents", match: "/incidents", group: "operate", shortcut: "i", description: "Warnings and incident workspaces" },
  { key: "translate", label: "Translation & Verification", short: "Translate", href: "/translate", match: "/translate", group: "operate", shortcut: "t", description: "Draft, check and review messages" },
  { key: "studio", label: "Design Studio", short: "Studio", href: "/studio", match: "/studio", group: "operate", shortcut: "d", description: "Flyers and cards for checked messages" },
  { key: "prepare", label: "Preparedness", short: "Prepare", href: "/prepare", match: "/prepare", group: "plan", shortcut: "p", description: "Simulate a warning area" },
  { key: "analytics", label: "Analytics & Testing", short: "Analytics", href: "/analytics", match: "/analytics", group: "plan", shortcut: "a", description: "How often the checks miss" },
  { key: "organization", label: "Organization", short: "Organization", href: "/organization", match: "/organization", group: "admin", shortcut: "g", description: "Team, roles and review assignments" },
  { key: "settings", label: "Settings", short: "Settings", href: "/settings", match: "/settings", group: "admin", shortcut: "s", description: "Profile, data sources and services" },
];

export function activeNav(pathname: string): NavItem | null {
  return NAV_ITEMS.find((n) => pathname === n.match || pathname.startsWith(`${n.match}/`)) ?? null;
}

export interface Crumb {
  label: string;
  href?: string;
  /** Technical value (an id): rendered in Geist Mono. */
  mono?: boolean;
}

const SUB_LABELS: Record<string, string> = {
  "/analytics/check": "Break it",
  "/translate/check": "Check any translation",
  "/planned": "Planned",
  "/coverage": "Coverage matrix",
  "/scoreboard": "Translator scoreboard",
  "/report": "After-action report",
  "/review": "Review packages",
  "/memory": "Translation memory",
  "/readback": "Human readback",
  "/prepare/library": "FCC template library",
  "/prepare/drills": "Preparedness drills",
};

/** Breadcrumbs from the pathname alone, so every page gets them without wiring. */
export function crumbsFor(pathname: string): Crumb[] {
  const nav = activeNav(pathname);
  if (!nav) {
    const label = SUB_LABELS[pathname];
    return label ? [{ label }] : [{ label: "Last Mile" }];
  }
  const crumbs: Crumb[] = [{ label: nav.label, href: nav.href }];
  const rest = pathname.slice(nav.match.length).split("/").filter(Boolean);
  if (rest.length > 0) {
    const sub = SUB_LABELS[pathname];
    let label = sub ?? rest[0] ?? "";
    try {
      label = sub ?? decodeURIComponent(label);
    } catch {
      /* keep the raw segment */
    }
    crumbs.push({ label: label === DEMO_INCIDENT_ID ? "Hurricane Ida replay" : label, mono: !sub && label !== DEMO_INCIDENT_ID });
  }
  const last = crumbs[crumbs.length - 1];
  if (last) delete last.href;
  return crumbs;
}
