import type { AlertsResponse, HealthResponse, LanguageInfo } from "@/contracts";
import type { StatusKind } from "@/components/common/StatusBadge";
import { modelLabel } from "@/lib/client/modelLabel";

/**
 * Pure logic for the Settings screen. Service and data-source status is derived only from what the server
 * reports (/api/health, /api/alerts, /api/languages) and from files the server read at request time.
 * Nothing here invents a status: a value the server did not report is shown as not reported.
 */

/* ---------- sections ---------- */

export const SETTINGS_SECTIONS = [
  { id: "profile", label: "Profile", group: "Preferences", description: "Who you are in this workspace." },
  { id: "notifications", label: "Notifications", group: "Preferences", description: "What the notification center lists." },
  { id: "appearance", label: "Appearance", group: "Preferences", description: "Text size, motion and layout." },
  { id: "languages", label: "Language preferences", group: "Preferences", description: "The languages and format you work in most." },
  { id: "security", label: "Security", group: "Preferences", description: "Sign-in, keys and what this browser stores." },
  { id: "services", label: "Connected services", group: "System", description: "Models and feeds the server uses right now." },
  { id: "data", label: "Data sources", group: "System", description: "Where every number and text comes from." },
  { id: "application", label: "Application", group: "System", description: "Build, shortcuts and local data." },
] as const;
export type SettingsSection = (typeof SETTINGS_SECTIONS)[number]["id"];
export const SETTINGS_GROUPS = ["Preferences", "System"] as const;

export function parseSection(raw: string | null | undefined): SettingsSection {
  return SETTINGS_SECTIONS.some((s) => s.id === raw) ? (raw as SettingsSection) : "profile";
}

/* ---------- server data (read from disk by loadServerData.ts) ---------- */

export interface SettingsServerData {
  census: {
    dataVintage: string;
    tableUsed: string;
    builtAt: string | null;
    tractStates: { name: string; tractCount: number | null }[];
    countyUnits: number | null;
    sources: { key: string; url: string }[];
  } | null;
  fcc: { sourceUrl: string; retrievedAt: string; languageCount: number; alertTypeCount: number; totalTemplates: number; usableTemplates: number } | null;
  demoAlert: { event: string; areaDesc: string; senderName: string; sent: string; sourceUrl: string | null; demoNote: string | null } | null;
  demoDrafts: number | null;
  /** The seeded-error test run, or null when it has not been run (shown as "Not measured yet"). */
  metrics: { runAt: string; gitSha: string; generator: string | null; verifier: string | null; languages: string[] } | null;
  metricsProblem: string | null;
  defaultMode: "live" | "demo";
}

/* ---------- services ---------- */

export type ServiceState = "connected" | "not_configured" | "off" | "stale" | "unreachable" | "not_built" | "not_reported" | "checking";

export const SERVICE_STATUS: Record<Exclude<ServiceState, "checking">, { kind: StatusKind; label: string }> = {
  connected: { kind: "live", label: "Connected" },
  not_configured: { kind: "could_not_run", label: "Not configured" },
  off: { kind: "skipped", label: "Switched off" },
  stale: { kind: "stale", label: "Stale" },
  unreachable: { kind: "offline", label: "Unreachable" },
  not_built: { kind: "not_checked", label: "Not built" },
  not_reported: { kind: "not_checked", label: "Not reported" },
};

export interface ServiceFact {
  label: string;
  value: string;
  mono?: boolean;
  /** The raw value behind a friendly one (a model id), for a tooltip. */
  title?: string;
}

export interface ServiceRow {
  id: string;
  name: string;
  purpose: string;
  state: ServiceState;
  /** One sentence saying what the state means for the person using the app. */
  summary: string;
  facts: ServiceFact[];
}

/** The company behind a model id, from its prefix. Null when the id does not say. */
export function modelProvider(id: string | null | undefined): string | null {
  const raw = id?.trim();
  if (!raw) return null;
  if (raw.startsWith("groq:")) return "Groq";
  if (raw.startsWith("claude:") || raw.startsWith("claude-")) return "Anthropic";
  if (raw.startsWith("gemini")) return "Google Gemini";
  return null;
}

/** One display name per model: the friendly label, without the provider suffix (the provider has its own row). */
export function modelDisplayName(id: string | null | undefined): string | null {
  return modelLabel(id)?.replace(/\s*\((Anthropic|on Groq)\)$/, "") ?? null;
}

const KEY_SET = "Set on the server. Never sent to the browser.";
const KEY_MISSING = "No key on the server";

/**
 * The two model roles, from /api/health. The server reports a model id only when a key for it is configured
 * (contract v4), so a null id means "not configured". Loading is "checking"; an older server is "not reported".
 */
export function modelServices(health: HealthResponse | undefined, failed = false): ServiceRow[] {
  const base = [
    { id: "generator", name: "Drafting model", purpose: "Writes the translated draft." },
    { id: "verifier", name: "Checking model", purpose: "Back-translates and compares the draft in a separate call. It never sees the English source when it back-translates." },
  ] as const;
  if (!health) {
    return base.map((b) => ({ ...b, state: failed ? "unreachable" : "checking", summary: failed ? "The server did not answer the status request, so nothing is known about this model." : "Asking the server.", facts: [] }));
  }
  if (!health.models) {
    return base.map((b) => ({ ...b, state: "not_reported", summary: "This server does not report which models it uses.", facts: [] }));
  }
  const remaining = health.budget.modelCallsRemainingToday;
  const budget: ServiceFact = { label: "Model calls left today", value: remaining === null ? "No budget: no model key" : new Intl.NumberFormat("en-US").format(remaining), mono: remaining !== null };
  const facts = (id: string | null): ServiceFact[] =>
    id
      ? [
          { label: "Model", value: modelDisplayName(id) ?? id, title: id },
          { label: "Provider", value: modelProvider(id) ?? "Not stated in the model id" },
          { label: "Model id", value: id, mono: true },
          { label: "API key", value: KEY_SET },
          budget,
        ]
      : [{ label: "API key", value: KEY_MISSING }];

  const g = health.models.generator;
  const v = health.models.verifier;
  const generator: ServiceRow = {
    ...base[0],
    state: !g ? "not_configured" : health.liveGenerationEnabled ? "connected" : "off",
    summary: !g
      ? "No model key is configured, so new drafts cannot be generated. Saved replay drafts still load, and you can paste your own text to check."
      : health.liveGenerationEnabled
        ? "The server can generate new drafts."
        : "A model is configured, but live generation is switched off on this server. Saved replay drafts still load.",
    facts: facts(g),
  };
  const verifier: ServiceRow = {
    ...base[1],
    state: !v ? "not_configured" : health.modelChecksAvailable ? "connected" : "off",
    summary: !v
      ? "No model key is configured, so the AI checks cannot run. Rule checks still run; AI check rows show as could not run, never as passed."
      : health.modelChecksAvailable
        ? "The AI checks can run."
        : "A model is configured, but model checks are switched off on this server. AI check rows show as could not run.",
    facts: facts(v),
  };
  return [generator, verifier];
}

/** True when both roles report the same model id: the separation between writer and checker is then weaker. */
export function sameModelForBothRoles(health: HealthResponse | undefined): boolean {
  const m = health?.models;
  return Boolean(m?.generator && m.verifier && m.generator === m.verifier);
}

export type FeedInput = { status: "pending" } | { status: "error"; message: string } | { status: "success"; data: Pick<AlertsResponse, "stale" | "fetchedAt" | "alerts" | "warnings" | "dataMode"> };

/** The National Weather Service alert feed, from the live /api/alerts answer. */
export function feedService(feed: FeedInput, formatTime: (iso: string) => string | null): ServiceRow {
  const base = { id: "nws", name: "National Weather Service alerts", purpose: "Active warnings and their areas, from api.weather.gov. No key needed." };
  if (feed.status === "pending") return { ...base, state: "checking", summary: "Asking the server for the live feed.", facts: [] };
  if (feed.status === "error") return { ...base, state: "unreachable", summary: `The live feed could not be read: ${feed.message} The Hurricane Ida replay still works.`, facts: [] };
  const { data } = feed;
  const offline = data.dataMode === "offline";
  const facts: ServiceFact[] = [
    { label: "Active warnings", value: new Intl.NumberFormat("en-US").format(data.alerts.length), mono: true },
    { label: data.stale ? "Last good copy" : "Last fetched", value: formatTime(data.fetchedAt) ?? data.fetchedAt, mono: true },
  ];
  for (const w of data.warnings) facts.push({ label: "Server note", value: w });
  if (offline) return { ...base, state: "unreachable", summary: "The National Weather Service did not respond and there is no saved copy. The Hurricane Ida replay still works.", facts };
  if (data.stale) return { ...base, state: "stale", summary: "The National Weather Service did not respond. The list shows the last copy the server received.", facts };
  return { ...base, state: "connected", summary: "The server reached the National Weather Service.", facts };
}

/** Things an emergency platform might be expected to connect to, and that this build does not. Stated plainly. */
export const UNBUILT_SERVICES: { id: string; name: string; reason: string }[] = [
  { id: "ipaws", name: "IPAWS and Wireless Emergency Alerts", reason: "Last Mile never issues or transmits alerts. It prepares checked drafts for a human alert originator, who uses their own authorized system." },
  { id: "sms", name: "Text message gateway", reason: "No sending of any kind is built. Drafts are exported as files." },
  { id: "email", name: "Email and push notifications", reason: "Nothing is delivered to anyone. Notifications exist only inside this app." },
  { id: "sso", name: "Sign-in and single sign-on", reason: "This build has no accounts. The profile and team are sample data." },
];

/* ---------- languages ---------- */

export interface LanguageCoverage {
  glossary: string;
  wordLists: string;
}

/** Sourcing coverage of one language's research content, in the server's own counts. */
export function languageCoverage(l: Pick<LanguageInfo, "glossary" | "negationMarkers" | "directionPairs">): LanguageCoverage {
  const part = (sourced: number, total: number, noun: string) => (total === 0 ? `no ${noun} yet` : `${sourced} of ${total} ${noun} sourced`);
  return {
    glossary: part(l.glossary.sourced, l.glossary.total, "glossary terms"),
    wordLists: `${part(l.negationMarkers.sourced, l.negationMarkers.count, "negation words")}; ${part(l.directionPairs.sourced, l.directionPairs.count, "direction pairs")}`,
  };
}

/* ---------- this browser's storage ---------- */

export const LOCAL_KEYS: { key: string; holds: string }[] = [
  { key: "last-mile-shell", holds: "Sidebar state, chosen sample organization, pinned incident, read notifications" },
  { key: "last-mile-preferences", holds: "The preferences on this screen" },
  { key: "last-mile-organization", holds: "Changes made on the Organization screen and its audit history" },
];

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  return `${(n / 1024).toFixed(n < 10 * 1024 ? 1 : 0)} kB`;
}

export interface LocalDataRow {
  key: string;
  holds: string;
  /** Size of the stored value in bytes, or null when nothing is stored under the key. */
  bytes: number | null;
}

export function localDataRows(read: (key: string) => string | null): LocalDataRow[] {
  return LOCAL_KEYS.map(({ key, holds }) => {
    const value = read(key);
    return { key, holds, bytes: value === null ? null : new TextEncoder().encode(value).length };
  });
}
