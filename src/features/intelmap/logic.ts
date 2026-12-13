/**
 * Pure logic for the Intelligence Map: language priority rows, Census unit helpers, shading scales,
 * data freshness and search. No React, no fetch: everything here is unit tested (tests/ui/intel-map.test.ts).
 *
 * Every number comes from the server (/api/impact, /api/impact/units, /api/compose). Nothing is invented:
 * a value the data does not carry is `null` and the UI says so.
 */
import type { AlertSummary, ComposeResult, Estimate, FeatureCollection, Format, ImpactResult, LanguageEstimate } from "@/contracts";
import { SEQUENTIAL_RAMP } from "@/components/map/theme";
import { languageFlag, type LanguageFlag } from "@/features/alert/labels";

/* ------------------------------------------------------------------ message status */

/** The formats the demo has real, precomputed gate results for (flyer is left out: no result exists for it). */
export const STATUS_FORMATS: { format: Format; label: string }[] = [
  { format: "wea360", label: "Phone alert 360" },
  { format: "wea90", label: "Phone alert 90" },
  { format: "sms", label: "SMS" },
  { format: "radio", label: "Radio" },
];

export type FormatVerdict =
  | { kind: "passed"; checkedAt: string }
  | { kind: "failed"; failed: string[] }
  | { kind: "needs_human" }
  | { kind: "unavailable"; reason: string };

/**
 * One server compose result as a verdict. A pass needs the server's status AND its signed token:
 * a "passed" status with no token is never shown as a pass.
 */
export function verdictFrom(result: Pick<ComposeResult, "status" | "final">): FormatVerdict {
  if (result.status === "passed_automated") {
    return result.final.token ? { kind: "passed", checkedAt: result.final.checkedAt } : { kind: "unavailable", reason: "The server sent no signed pass." };
  }
  if (result.status === "needs_human") return { kind: "needs_human" };
  return { kind: "failed", failed: result.final.checks.filter((c) => c.status === "fail").map((c) => c.label) };
}

export type MessageStatus =
  /** No language config in content/languages: Last Mile cannot draft or check this language. */
  | { kind: "unsupported" }
  /** Supported, but nothing has been drafted for this warning (live warnings, or results not requested). */
  | { kind: "no_draft" }
  | { kind: "loading" }
  /** Real gate results, one per format that answered. */
  | { kind: "results"; verdicts: { format: Format; label: string; verdict: FormatVerdict }[] };

export interface StatusSummary {
  /** StatusBadge kind. "pass" only when at least one format has a real signed pass. */
  status: "pass" | "fail" | "pending" | "not_checked" | "could_not_run";
  text: string;
  /** Sort key: drafts that passed first, then blocked, then nothing yet, then unsupported. */
  order: number;
}

export function summarizeStatus(s: MessageStatus): StatusSummary {
  if (s.kind === "unsupported") return { status: "not_checked", text: "Not supported yet", order: 5 };
  if (s.kind === "no_draft") return { status: "not_checked", text: "No draft yet", order: 4 };
  if (s.kind === "loading") return { status: "not_checked", text: "Loading results", order: 4 };
  const answered = s.verdicts.filter((v) => v.verdict.kind !== "unavailable");
  if (answered.length === 0) return { status: "could_not_run", text: "Results unavailable", order: 3 };
  const passed = answered.filter((v) => v.verdict.kind === "passed").length;
  const human = answered.filter((v) => v.verdict.kind === "needs_human").length;
  if (passed > 0) {
    return { status: "pass", text: passed === answered.length ? "Passed automated checks" : `Passed automated checks: ${passed} of ${answered.length} formats`, order: 0 };
  }
  if (human > 0) return { status: "pending", text: `Needs human review: ${human} of ${answered.length} formats`, order: 1 };
  return { status: "fail", text: "Blocked: failed checks", order: 2 };
}

/** "Phone alert 360, Radio" for the formats with a given verdict. */
export function formatsWith(s: MessageStatus, kind: FormatVerdict["kind"]): string[] {
  return s.kind === "results" ? s.verdicts.filter((v) => v.verdict.kind === kind).map((v) => v.label) : [];
}

/** The distinct failed-check labels across formats, most common first: the plain "why blocked" line. */
export function failedReasons(s: MessageStatus): string[] {
  if (s.kind !== "results") return [];
  const count = new Map<string, number>();
  for (const v of s.verdicts) if (v.verdict.kind === "failed") for (const label of v.verdict.failed) count.set(label, (count.get(label) ?? 0) + 1);
  return [...count.entries()].sort((a, b) => b[1] - a[1]).map(([label]) => label);
}

/* ------------------------------------------------------------------ language priority rows */

export interface LanguageRow {
  code: string;
  name: string;
  isGroup: boolean;
  /** People 5+ who speak English less than "very well" (the only per-language count the data has). */
  people: number;
  estimate: Estimate;
  /** Share of everyone in the area with potential language-access needs. Null when the total is 0. */
  shareOfAffected: number | null;
  /** Margin of error as a fraction of the estimate. Null when the estimate is 0. */
  relativeMoe: number | null;
  /** True when the 90% range is as wide as half the estimate, or the count is under 100. */
  wideRange: boolean;
  flag: LanguageFlag;
  /** Rank by estimated people among languages phone alerts do not carry (1 = most people). Null when carried. */
  priority: number | null;
  /** Sort key for the priority column: ranked languages first, carried languages last. */
  priorityOrder: number;
  splitMethod: LanguageEstimate["splitMethod"];
  supported: boolean;
  message: MessageStatus;
  /** Flat sort key and text for the status column. */
  statusOrder: number;
  statusText: string;
}

/**
 * The language priority table. Priority is a transparent rank, not a score: languages that today's phone
 * alerts do not carry, ordered by estimated people.
 */
export function languageRows(impact: Pick<ImpactResult, "languages" | "totals">, statuses: Record<string, MessageStatus> = {}): LanguageRow[] {
  const total = impact.totals.lepAll.estimate;
  let rank = 0;
  return [...impact.languages]
    .sort((a, b) => b.estimate.estimate - a.estimate.estimate)
    .map((l) => {
      const flag = languageFlag(l);
      const priority = flag === "phone_alerts" ? null : ++rank;
      const e = l.estimate;
      const relativeMoe = e.estimate > 0 ? e.moe / e.estimate : null;
      const message: MessageStatus = l.supportedByLastMile ? (statuses[l.code] ?? { kind: "no_draft" }) : { kind: "unsupported" };
      const summary = summarizeStatus(message);
      return {
        code: l.code,
        name: l.name,
        isGroup: l.isGroup,
        people: e.estimate,
        estimate: e,
        shareOfAffected: total > 0 ? e.estimate / total : null,
        relativeMoe,
        wideRange: e.estimate < 100 || (relativeMoe !== null && relativeMoe >= 0.5),
        flag,
        priority,
        priorityOrder: priority ?? Number.MAX_SAFE_INTEGER,
        splitMethod: l.splitMethod,
        supported: l.supportedByLastMile,
        message,
        statusOrder: summary.order,
        statusText: summary.text,
      };
    });
}

export type LanguageFilter = "all" | "no_template" | "supported";

export function filterLanguageRows(rows: LanguageRow[], filter: LanguageFilter): LanguageRow[] {
  if (filter === "no_template") return rows.filter((r) => r.flag === "no_template");
  if (filter === "supported") return rows.filter((r) => r.supported);
  return rows;
}

/** "3.2%": one decimal, floored so a share is never rounded up. Under 0.1% says so. */
export function sharePercent(share: number | null): string {
  if (share === null || !Number.isFinite(share)) return "Not available";
  if (share > 0 && share < 0.001) return "under 0.1%";
  return `${(Math.floor(share * 1000) / 10).toFixed(1)}%`;
}

/** "±4%": margin of error relative to the estimate, rounded up so uncertainty is never understated. */
export function relativeMoeLabel(rel: number | null): string {
  if (rel === null || !Number.isFinite(rel)) return "Not available";
  return `±${Math.ceil(rel * 100)}%`;
}

/* ------------------------------------------------------------------ Census units on the map */

export interface UnitProps {
  geoid: string;
  name: string;
  /** Share of the unit's area inside the warning (0 to 1). */
  fraction: number;
  /** Share of people 5+ in the unit who speak English less than "very well". */
  lepShare: number;
  /** Estimated people (other than English or Spanish), allocated to the warning by area. */
  lepOtherThanSpanish: number;
  /** County-level unit (lower precision): tract data is not loaded for that state. */
  isCounty: boolean;
}

type UnitFeature = FeatureCollection["features"][number];

/** Tract geoids have 11 digits (state 2 + county 3 + tract 6); county geoids have 5. */
export function isCountyGeoid(geoid: string): boolean {
  return geoid.length <= 5;
}

export function unitProps(feature: { properties: Record<string, unknown> | null }): UnitProps {
  const p = feature.properties ?? {};
  const geoid = String(p.geoid ?? "");
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : Number(v) || 0);
  return {
    geoid,
    name: String(p.name ?? "Census unit"),
    fraction: num(p.fraction),
    lepShare: num(p.lepShare),
    lepOtherThanSpanish: num(p.lepOtherThanSpanish),
    isCounty: isCountyGeoid(geoid),
  };
}

/** Tracts and county-fallback units as separate collections: counties are drawn hatched. */
export function splitUnits(units: FeatureCollection | null | undefined): { tracts: FeatureCollection; counties: FeatureCollection; byId: Map<string, UnitFeature> } {
  const tracts: UnitFeature[] = [];
  const counties: UnitFeature[] = [];
  const byId = new Map<string, UnitFeature>();
  for (const f of units?.features ?? []) {
    const geoid = String(f.properties.geoid ?? "");
    if (!geoid) continue;
    byId.set(geoid, f);
    (isCountyGeoid(geoid) ? counties : tracts).push(f);
  }
  return { tracts: { type: "FeatureCollection", features: tracts }, counties: { type: "FeatureCollection", features: counties }, byId };
}

/** The units with the most estimated people allocated to the warning (the "where to start" list). */
export function topUnits(units: FeatureCollection | null | undefined, n: number): UnitProps[] {
  return (units?.features ?? [])
    .map(unitProps)
    .filter((u) => u.geoid)
    .sort((a, b) => b.lepOtherThanSpanish - a.lepOtherThanSpanish)
    .slice(0, n);
}

/** "Bronx County" from a tract geoid needs a lookup we do not ship; the geoid's parts are shown instead. */
export function geoidParts(geoid: string): { state: string; county: string; tract: string | null } {
  return { state: geoid.slice(0, 2), county: geoid.slice(2, 5), tract: geoid.length > 5 ? geoid.slice(5) : null };
}

/* ------------------------------------------------------------------ shading */

export type Shading = "lep_share" | "gap_people" | "none";

export const LEP_SHARE_BREAKS = [0.05, 0.1, 0.2, 0.3] as const;
/** Estimated people per unit (other than English or Spanish), allocated to the warning. */
export const GAP_PEOPLE_BREAKS = [50, 150, 400, 1000] as const;

const fmt = new Intl.NumberFormat("en-US");

export interface ShadingScale {
  id: Exclude<Shading, "none">;
  property: "lepShare" | "lepOtherThanSpanish";
  title: string;
  note: string;
  breaks: readonly number[];
  colors: readonly string[];
  /** One label per color step, low to high. */
  labels: string[];
}

export const SHADING_SCALES: Record<Exclude<Shading, "none">, ShadingScale> = {
  lep_share: {
    id: "lep_share",
    property: "lepShare",
    title: "Share with potential language-access needs",
    note: "People 5+ who speak English less than \"very well\", per Census unit. Brighter is higher.",
    breaks: LEP_SHARE_BREAKS,
    colors: SEQUENTIAL_RAMP,
    labels: ["<5%", "5%", "10%", "20%", "30%+"],
  },
  gap_people: {
    id: "gap_people",
    property: "lepOtherThanSpanish",
    title: "Communication gap: estimated people",
    note: "People with potential language-access needs who speak a language other than English or Spanish, per Census unit, allocated to the warning by area. Brighter is more.",
    breaks: GAP_PEOPLE_BREAKS,
    colors: SEQUENTIAL_RAMP,
    labels: ["<50", "50", "150", "400", `${fmt.format(1000)}+`],
  },
};

/** Which color step a value falls in (0 = lowest). */
export function bucketOf(value: number, breaks: readonly number[]): number {
  let i = 0;
  while (i < breaks.length && value >= (breaks[i] ?? Infinity)) i += 1;
  return i;
}

/** MapLibre "step" expression matching bucketOf for a scale. */
export function stepExpression(scale: ShadingScale): unknown[] {
  const expr: unknown[] = ["step", ["coalesce", ["get", scale.property], 0], scale.colors[0]];
  scale.breaks.forEach((b, i) => expr.push(b, scale.colors[i + 1]));
  return expr;
}

/* ------------------------------------------------------------------ freshness */

export interface Freshness {
  /** "historical": an archived warning replayed as DEMO DATA. */
  kind: "live" | "stale" | "offline" | "historical";
  /** Plain sentence for the panel. */
  text: string;
  /** Age of the copy on screen, e.g. "4 min" or "5 years". Null when unknown. */
  age: string | null;
}

export function ageLabel(fromIso: string | null, now: Date): string | null {
  if (!fromIso) return null;
  const t = new Date(fromIso).getTime();
  if (!Number.isFinite(t)) return null;
  const min = Math.max(0, Math.round((now.getTime() - t) / 60_000));
  if (min < 1) return "under 1 min";
  if (min < 60) return `${min} min`;
  if (min < 48 * 60) return `${Math.floor(min / 60)} h ${min % 60} min`;
  const days = Math.round(min / (24 * 60));
  if (days < 730) return `${days} days`;
  return `${Math.floor(days / 365.25)} years`;
}

/** How fresh the warning on screen is, from what the server actually reported (never assumed live). */
export function freshnessOf(
  alert: Pick<AlertSummary, "dataMode" | "sent"> | null,
  feed: { dataMode: string; fetchedAt: string; stale: boolean } | null,
  now: Date,
): Freshness {
  if (alert?.dataMode === "demo") {
    const age = ageLabel(alert.sent, now);
    return { kind: "historical", age, text: `Archived warning${age ? `, issued ${age} ago` : ""}. A historical replay, not a current alert.` };
  }
  if (!feed) return { kind: "live", age: null, text: "Waiting for the National Weather Service feed." };
  const age = ageLabel(feed.fetchedAt, now);
  if (feed.dataMode === "offline") return { kind: "offline", age, text: "The National Weather Service could not be reached and there is no saved copy." };
  if (feed.stale || feed.dataMode === "stale") {
    return { kind: "stale", age, text: `The National Weather Service did not respond. This is the last copy received${age ? `, ${age} old` : ""}. It may be out of date.` };
  }
  return { kind: "live", age, text: `Fetched from api.weather.gov${age ? ` ${age} ago` : ""}. The feed refreshes every minute.` };
}

/** True when a live warning's expiry time has passed. */
export function isExpired(expires: string | null, now: Date): boolean {
  if (!expires) return false;
  const t = new Date(expires).getTime();
  return Number.isFinite(t) && t < now.getTime();
}

/* ------------------------------------------------------------------ search */

export type SearchHit =
  | { kind: "warning"; id: string; title: string; detail: string }
  | { kind: "unit"; id: string; title: string; detail: string }
  | { kind: "language"; id: string; title: string; detail: string };

/** Search over what is loaded on the map: warnings, Census units and languages. Case-insensitive substring match. */
export function searchMap(
  query: string,
  data: { warnings: Pick<AlertSummary, "id" | "event" | "areaDesc">[]; units: UnitProps[]; languages: Pick<LanguageRow, "code" | "name" | "people">[] },
  limit = 5,
): SearchHit[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  const has = (s: string) => s.toLowerCase().includes(q);
  const hits: SearchHit[] = [];
  for (const w of data.warnings) {
    if (hits.length >= limit) break;
    if (has(w.event) || has(w.areaDesc) || has(w.id)) hits.push({ kind: "warning", id: w.id, title: w.event, detail: w.areaDesc });
  }
  const langs = data.languages.filter((l) => has(l.name) || l.code.toLowerCase() === q).slice(0, limit);
  for (const l of langs) hits.push({ kind: "language", id: l.code, title: l.name, detail: l.people < 100 ? "under 100 people (estimate)" : `≈ ${fmt.format(Math.round(l.people))} people (estimate)` });
  const units = data.units.filter((u) => has(u.name) || u.geoid.startsWith(q)).slice(0, limit);
  for (const u of units) hits.push({ kind: "unit", id: u.geoid, title: u.name, detail: `GEOID ${u.geoid}` });
  return hits;
}

/* ------------------------------------------------------------------ geometry */

export type Bounds = [[number, number], [number, number]];

/** [[west, south], [east, north]] for any GeoJSON coordinates array. */
export function boundsOf(coordinates: unknown): Bounds | null {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  const visit = (c: unknown): void => {
    if (Array.isArray(c) && typeof c[0] === "number" && typeof c[1] === "number") {
      w = Math.min(w, c[0]); e = Math.max(e, c[0]); s = Math.min(s, c[1]); n = Math.max(n, c[1]);
    } else if (Array.isArray(c)) c.forEach(visit);
  };
  visit(coordinates);
  return Number.isFinite(w) ? [[w, s], [e, n]] : null;
}

/** The northernmost vertex of a geometry: where the warning's map label is anchored. */
export function topVertex(coordinates: unknown): [number, number] | null {
  let best: [number, number] | null = null;
  const visit = (c: unknown): void => {
    if (Array.isArray(c) && typeof c[0] === "number" && typeof c[1] === "number") {
      if (!best || c[1] > best[1]) best = [c[0], c[1]];
    } else if (Array.isArray(c)) c.forEach(visit);
  };
  visit(coordinates);
  return best;
}
