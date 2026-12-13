/**
 * Overlapping-alerts check (Planned item "Overlapping alerts"). Pure: callers pass alerts in.
 *
 * Three ways two alerts are found to overlap, strongest first:
 * - "polygon": both have an area shape and Turf finds a shared area above MIN_OVERLAP_KM2.
 * - "shared_zone": both list the same NWS UGC zone or county code, so they cover the same zone or county.
 *   (Used only when at least one of them has no shape to intersect.)
 * - "same_county": they only share a county (SAME code). The areas may or may not touch: reported as
 *   "may overlap", never as a confirmed overlap.
 */
import { area, bbox, feature, featureCollection, intersect } from "@turf/turf";
import type { Feature, MultiPolygon, Polygon } from "geojson";
import type { Geometry } from "@/contracts";
import { findActionCues, findConflicts, type ActionConflict, type ActionCue } from "./actions";

/** Shared slivers smaller than this (km²) are treated as touching edges, not an overlap. */
export const MIN_OVERLAP_KM2 = 0.5;

export interface OverlapCandidate {
  id: string;
  event: string;
  severity: string;
  urgency: string;
  certainty: string;
  headline: string | null;
  areaDesc: string;
  senderName: string;
  messageType: string;
  sent: string;
  /** onset, else effective, else sent. */
  start: string | null;
  /** ends, else expires. */
  end: string | null;
  instruction: string | null;
  geometry: Geometry | null;
  ugc: string[];
  same: string[];
  references: string[];
  sourceUrl: string;
  origin: "live" | "archive" | "demo";
  /** Why some fields are missing (archive records), shown to the user. */
  note: string | null;
}

export type OverlapMethod = "polygon" | "shared_zone" | "same_county";

export interface OverlapMatch {
  method: OverlapMethod;
  overlapKm2: number | null;
  /** Share of the viewed alert's area covered by the overlap (0..1), polygon method only. */
  shareOfThis: number | null;
  sharedCodes: string[];
  timeOverlap: boolean;
}

export interface OverlapItem extends OverlapMatch {
  alert: Omit<OverlapCandidate, "geometry" | "ugc" | "same" | "references">;
  cues: ActionCue[];
  conflicts: ActionConflict[];
}

type AreaFeature = Feature<Polygon | MultiPolygon>;

function toFeature(g: Geometry): AreaFeature {
  return feature(g as unknown as Polygon | MultiPolygon) as AreaFeature;
}

function boxesTouch(a: number[], b: number[]): boolean {
  return !(a[2]! < b[0]! || b[2]! < a[0]! || a[3]! < b[1]! || b[3]! < a[1]!);
}

/** Shared area of two shapes in km², or 0 when they do not overlap. */
export function overlapAreaKm2(a: Geometry, b: Geometry): number {
  const fa = toFeature(a);
  const fb = toFeature(b);
  if (!boxesTouch(bbox(fa), bbox(fb))) return 0;
  let shared: AreaFeature | null = null;
  try {
    shared = intersect(featureCollection([fa, fb])) as AreaFeature | null;
  } catch {
    return 0;
  }
  return shared ? area(shared) / 1e6 : 0;
}

export function areaKm2(g: Geometry): number {
  return area(toFeature(g)) / 1e6;
}

const ms = (s: string | null) => (s ? Date.parse(s) : NaN);

/** True when the two time windows overlap. A missing start or end is treated as open. */
export function windowsOverlap(a: Pick<OverlapCandidate, "start" | "end">, b: Pick<OverlapCandidate, "start" | "end">): boolean {
  const as = Number.isFinite(ms(a.start)) ? ms(a.start) : -Infinity;
  const ae = Number.isFinite(ms(a.end)) ? ms(a.end) : Infinity;
  const bs = Number.isFinite(ms(b.start)) ? ms(b.start) : -Infinity;
  const be = Number.isFinite(ms(b.end)) ? ms(b.end) : Infinity;
  return as < be && bs < ae;
}

/** Same alert, a cancellation, or one updates the other: not a separate overlapping alert. */
export function isSameThread(a: OverlapCandidate, b: OverlapCandidate): boolean {
  return a.id === b.id || a.references.includes(b.id) || b.references.includes(a.id);
}

const shared = (a: string[], b: string[]) => {
  const s = new Set(a);
  return [...new Set(b.filter((x) => s.has(x)))];
};

/** How (if at all) `other` overlaps `self`. Time windows must overlap too. */
export function classifyPair(self: OverlapCandidate, other: OverlapCandidate, selfAreaKm2?: number): OverlapMatch | null {
  if (isSameThread(self, other) || other.messageType === "Cancel" || self.messageType === "Cancel") return null;
  if (!windowsOverlap(self, other)) return null;
  if (self.geometry && other.geometry) {
    const km2 = overlapAreaKm2(self.geometry, other.geometry);
    if (km2 < MIN_OVERLAP_KM2) return null;
    const total = selfAreaKm2 ?? areaKm2(self.geometry);
    return { method: "polygon", overlapKm2: km2, shareOfThis: total > 0 ? Math.min(1, km2 / total) : null, sharedCodes: [], timeOverlap: true };
  }
  const zones = shared(self.ugc, other.ugc);
  if (zones.length) return { method: "shared_zone", overlapKm2: null, shareOfThis: null, sharedCodes: zones, timeOverlap: true };
  const counties = shared(self.same, other.same);
  if (counties.length) return { method: "same_county", overlapKm2: null, shareOfThis: null, sharedCodes: counties, timeOverlap: true };
  return null;
}

const SEVERITY_RANK = ["Extreme", "Severe", "Moderate", "Minor", "Unknown"];
const sevRank = (s: string) => {
  const i = SEVERITY_RANK.indexOf(s);
  return i === -1 ? SEVERITY_RANK.length : i;
};

export function toItem(self: OverlapCandidate, other: OverlapCandidate, match: OverlapMatch, selfCues = findActionCues(self.instruction)): OverlapItem {
  const { geometry: _g, ugc: _u, same: _s, references: _r, ...alert } = other;
  void _g; void _u; void _s; void _r;
  const cues = findActionCues(other.instruction);
  return { ...match, alert, cues, conflicts: findConflicts(selfCues, cues) };
}

/** Conflicts first, then confirmed area overlaps by severity and size. */
export function sortItems(items: OverlapItem[]): OverlapItem[] {
  return [...items].sort(
    (a, b) =>
      b.conflicts.length - a.conflicts.length ||
      sevRank(a.alert.severity) - sevRank(b.alert.severity) ||
      (b.overlapKm2 ?? 0) - (a.overlapKm2 ?? 0) ||
      a.alert.event.localeCompare(b.alert.event),
  );
}

export interface OverlapSplit {
  confirmed: OverlapItem[];
  possible: OverlapItem[];
}

/** Every candidate that overlaps `self`, split into confirmed and "may overlap" (same county only). */
export function findOverlaps(self: OverlapCandidate, candidates: OverlapCandidate[]): OverlapSplit {
  const selfArea = self.geometry ? areaKm2(self.geometry) : undefined;
  const selfCues = findActionCues(self.instruction);
  const confirmed: OverlapItem[] = [];
  const possible: OverlapItem[] = [];
  for (const c of candidates) {
    const m = classifyPair(self, c, selfArea);
    if (!m) continue;
    (m.method === "same_county" ? possible : confirmed).push(toItem(self, c, m, selfCues));
  }
  return { confirmed: sortItems(confirmed), possible: sortItems(possible) };
}

export interface OverlapCount {
  confirmed: number;
  possible: number;
}

/**
 * Overlap counts for every alert in a list (for the alerts page). Only pairs that share a zone, county
 * code or bounding box are compared, so a full live feed (hundreds of alerts) stays fast.
 */
export function countOverlaps(alerts: OverlapCandidate[]): Record<string, OverlapCount> {
  const out: Record<string, OverlapCount> = {};
  for (const a of alerts) out[a.id] = { confirmed: 0, possible: 0 };
  const pairs = new Set<string>();
  const index = (key: (a: OverlapCandidate) => string[]) => {
    const m = new Map<string, number[]>();
    alerts.forEach((a, i) => key(a).forEach((k) => m.set(k, [...(m.get(k) ?? []), i])));
    for (const list of m.values()) for (let x = 0; x < list.length; x++) for (let y = x + 1; y < list.length; y++) pairs.add(`${list[x]}|${list[y]}`);
  };
  index((a) => a.ugc.map((u) => `u:${u}`));
  index((a) => a.same.map((s) => `s:${s}`));
  const shaped = alerts.map((a, i) => ({ i, box: a.geometry ? bbox(toFeature(a.geometry)) : null })).filter((x) => x.box);
  for (let x = 0; x < shaped.length; x++)
    for (let y = x + 1; y < shaped.length; y++) if (boxesTouch(shaped[x]!.box!, shaped[y]!.box!)) pairs.add(`${shaped[x]!.i}|${shaped[y]!.i}`);
  const areas = new Map<number, number>();
  for (const key of pairs) {
    const [i, j] = key.split("|").map(Number) as [number, number];
    const a = alerts[i]!;
    const b = alerts[j]!;
    if (a.geometry && !areas.has(i)) areas.set(i, areaKm2(a.geometry));
    const m = classifyPair(a, b, areas.get(i));
    if (!m) continue;
    const field = m.method === "same_county" ? "possible" : "confirmed";
    out[a.id]![field]++;
    out[b.id]![field]++;
  }
  return out;
}
