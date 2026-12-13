// Impact engine (BUILD_SPEC section 9, task A-006). Pure: data is passed in, nothing is fetched.
import { area, bbox, booleanPointInPolygon, feature, featureCollection, intersect, union } from "@turf/turf";
import type { Feature, MultiPolygon, Polygon } from "geojson";
import {
  CONTRACT_VERSION,
  COPY,
  type DataMode,
  type Estimate,
  type FeatureCollection,
  type Geometry,
  type ImpactResult,
  type LanguageEstimate,
} from "@/contracts";
import type { LanguageInfo, TractFeature } from "./types";

export const SMALL_COUNT_WARNING = "Small counts under 100 are shown as ranges.";
/**
 * Coverage warning (A-018 fix). The cartographic-boundary shapes exclude water and we have no
 * water layer, so the text reports the real uncovered share and says "often water", never "is".
 */
export function outsideDataWarning(uncoveredPct: number, unitLabel: "tract" | "county"): string {
  const whole = Math.min(100, Math.max(0, Math.round(uncoveredPct)));
  const share = whole < 1 ? "Under 1%" : `About ${whole}%`;
  return `${share} of the warning area has no Census ${unitLabel} (often water; may also be outside the loaded states).`;
}
export const HOUSEHOLDS_NOTE =
  "Households where no one 14 or older speaks English 'very well' (Census term: limited English speaking household). Language groups are broad in this table.";
export const HOUSEHOLDS_UNAVAILABLE_WARNING =
  "Household figures (ACS B16002) are not available for every Census unit in this area, so no household total is shown.";
const COVERAGE_THRESHOLD = 0.95;

export interface ImpactOptions {
  /** Language codes that have a config file in content/languages. */
  languageConfigs: Set<string>;
  level: "tract" | "county";
  dataVintage: string;
  tableUsed: ImpactResult["tableUsed"];
  mode: DataMode;
  /** Language metadata keyed by code (data/census/meta.json `languageCodes`). */
  languageInfo: Record<string, LanguageInfo>;
  /** Extra warnings, e.g. the split-method approximation note. */
  extraWarnings?: string[];
}

type PolyFeature = Feature<Polygon | MultiPolygon>;
type Acc = { est: number; moeSq: number };

export interface Intersected {
  unit: TractFeature;
  fraction: number;
  interAreaM2: number;
  /** The part of the unit inside the polygon (kept so overlapping polygons can be merged without double counting). */
  inter: PolyFeature;
}

function toFeature(geometry: Geometry): PolyFeature {
  return feature(geometry as unknown as Polygon | MultiPolygon);
}

function bboxesOverlap(a: number[], b: number[]): boolean {
  const [ax0 = 0, ay0 = 0, ax1 = 0, ay1 = 0] = a;
  const [bx0 = 0, by0 = 0, bx1 = 0, by1 = 0] = b;
  return ax0 <= bx1 && bx0 <= ax1 && ay0 <= by1 && by0 <= ay1;
}

const bboxCache = new WeakMap<TractFeature, number[]>();
function unitBbox(unit: TractFeature): number[] {
  let b = bboxCache.get(unit);
  if (!b) {
    b = bbox(toFeature(unit.geometry));
    bboxCache.set(unit, b);
  }
  return b;
}

type Seg = [number, number, number, number];

/** Every ring segment of a Polygon or MultiPolygon (holes included). */
function polygonSegments(poly: PolyFeature): Seg[] {
  const g = poly.geometry;
  const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
  const segs: Seg[] = [];
  for (const rings of polys) {
    for (const ring of rings) {
      for (let i = 0; i + 1 < ring.length; i++) {
        const a = ring[i];
        const b = ring[i + 1];
        if (a && b) segs.push([a[0] ?? 0, a[1] ?? 0, b[0] ?? 0, b[1] ?? 0]);
      }
    }
  }
  return segs;
}

function orient(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number {
  return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
}

/** Conservative: true when the two closed segments cross or touch (collinear overlap counts as a hit). */
function segmentsTouch(s: Seg, ax: number, ay: number, bx: number, by: number): boolean {
  const [px, py, qx, qy] = s;
  const o1 = orient(ax, ay, bx, by, px, py);
  const o2 = orient(ax, ay, bx, by, qx, qy);
  const o3 = orient(px, py, qx, qy, ax, ay);
  const o4 = orient(px, py, qx, qy, bx, by);
  if (o1 === 0 && o2 === 0) return true; // collinear: be safe, fall back to the exact clip
  return o1 * o2 <= 0 && o3 * o4 <= 0;
}

/** True only when the whole unit bbox is provably inside the polygon, so the clip would return the unit unchanged. */
function bboxFullyInside(poly: PolyFeature, segs: Seg[], b: number[]): boolean {
  const [x0 = 0, y0 = 0, x1 = 0, y1 = 0] = b;
  if (!booleanPointInPolygon([x0, y0], poly)) return false;
  for (const s of segs) {
    const [px, py, qx, qy] = s;
    if (px >= x0 && px <= x1 && py >= y0 && py <= y1) return false;
    if (qx >= x0 && qx <= x1 && qy >= y0 && qy <= y1) return false;
    if (
      segmentsTouch(s, x0, y0, x1, y0) ||
      segmentsTouch(s, x1, y0, x1, y1) ||
      segmentsTouch(s, x1, y1, x0, y1) ||
      segmentsTouch(s, x0, y1, x0, y0)
    ) {
      return false;
    }
  }
  return true;
}

/** Steps 1 and 2: bbox prefilter, then exact intersection and area fraction per unit. */
export function intersectUnits(polygon: Geometry, units: TractFeature[]): { polygonAreaM2: number; hits: Intersected[] } {
  const poly = toFeature(polygon);
  const polyBbox = bbox(poly);
  const segs = polygonSegments(poly);
  const hits: Intersected[] = [];
  for (const unit of units) {
    const ub = unitBbox(unit);
    if (!bboxesOverlap(polyBbox, ub)) continue;
    // Fast path: a unit wholly inside the polygon clips to itself, so skip the expensive intersect.
    const inter = bboxFullyInside(poly, segs, ub)
      ? toFeature(unit.geometry)
      : intersect(featureCollection([poly, toFeature(unit.geometry)]));
    if (!inter) continue;
    const interAreaM2 = area(inter);
    if (interAreaM2 <= 0 || unit.properties.areaM2 <= 0) continue;
    const fraction = Math.min(1, Math.max(0, interAreaM2 / unit.properties.areaM2));
    hits.push({ unit, fraction, interAreaM2, inter });
  }
  return { polygonAreaM2: area(poly), hits };
}

function add(acc: Acc, fraction: number, [est, moe]: [number, number]): void {
  acc.est += fraction * est;
  acc.moeSq += (fraction * moe) ** 2;
}

/** Step 5: final Estimate. Rounded to whole people at output time only. */
export function toEstimate(est: number, moe: number): Estimate {
  const e = Math.max(0, est);
  const m = Math.max(0, moe);
  return {
    estimate: Math.round(e),
    moe: Math.round(m),
    low: Math.round(Math.max(0, e - m)),
    high: Math.round(e + m),
  };
}

function fromAcc(acc: Acc): Estimate {
  return toEstimate(acc.est, Math.sqrt(acc.moeSq));
}

/**
 * Merge hit lists from several polygons (e.g. overlapping alerts) so each unit is counted once:
 * a unit hit by more than one polygon uses the union of its intersections.
 */
export function mergeHits(hitLists: Intersected[][]): Intersected[] {
  const byUnit = new Map<string, Intersected[]>();
  for (const list of hitLists) {
    for (const hit of list) {
      const key = hit.unit.properties.geoid;
      const arr = byUnit.get(key);
      if (arr) arr.push(hit);
      else byUnit.set(key, [hit]);
    }
  }
  const out: Intersected[] = [];
  for (const hits of byUnit.values()) {
    const first = hits[0];
    if (!first) continue;
    if (hits.length === 1) {
      out.push(first);
      continue;
    }
    const merged = union(featureCollection(hits.map((h) => h.inter))) as PolyFeature | null;
    // If turf cannot union the parts, keep the largest single intersection (never over-count).
    const inter = merged ?? hits.reduce((a, b) => (b.interAreaM2 > a.interAreaM2 ? b : a)).inter;
    const interAreaM2 = area(inter);
    const fraction = Math.min(1, Math.max(0, interAreaM2 / first.unit.properties.areaM2));
    out.push({ unit: first.unit, fraction, interAreaM2, inter });
  }
  return out;
}

export function computeImpact(polygon: Geometry, units: TractFeature[], opts: ImpactOptions): ImpactResult {
  const { polygonAreaM2, hits } = intersectUnits(polygon, units);
  return aggregateHits(hits, polygonAreaM2, opts);
}

/** Steps 3 to 5 of the impact method: weight each unit's estimates by its area fraction and sum (MOE root-sum-square). */
export function aggregateHits(hits: Intersected[], polygonAreaM2: number, opts: ImpactOptions): ImpactResult {

  const pop5: Acc = { est: 0, moeSq: 0 };
  const lepAll: Acc = { est: 0, moeSq: 0 };
  const hhTotal: Acc = { est: 0, moeSq: 0 };
  const hhLimited: Acc = { est: 0, moeSq: 0 };
  let hhMissing = 0;
  const perLang = new Map<string, Acc>();
  let coveredAreaM2 = 0;

  for (const { unit, fraction, interAreaM2 } of hits) {
    coveredAreaM2 += interAreaM2;
    add(pop5, fraction, unit.properties.pop5);
    add(lepAll, fraction, unit.properties.lepAll);
    const hh = unit.properties.hh;
    if (hh) {
      add(hhTotal, fraction, hh.total);
      add(hhLimited, fraction, hh.limited);
    } else if (unit.properties.pop5[0] > 0) {
      // No B16002 row. Zero-population units (offshore water tracts) have none and add nothing; any other unit blocks the total.
      hhMissing++;
    }
    for (const [code, value] of Object.entries(unit.properties.lep)) {
      let acc = perLang.get(code);
      if (!acc) {
        acc = { est: 0, moeSq: 0 };
        perLang.set(code, acc);
      }
      add(acc, fraction, value);
    }
  }

  const es = perLang.get("es") ?? { est: 0, moeSq: 0 };
  // lepOtherThanSpanish = lepAll - es; MOE sqrt(moeAll^2 + moeEs^2) (approximation, logged in decisions).
  const otherThanSpanish = toEstimate(lepAll.est - es.est, Math.sqrt(lepAll.moeSq + es.moeSq));

  const noFcc: Acc = { est: 0, moeSq: 0 };
  const languages: LanguageEstimate[] = [];
  for (const [code, acc] of perLang) {
    if (code === "en") continue;
    const info = opts.languageInfo[code];
    const fcc = info?.fccTemplateLanguage ?? false;
    if (!fcc) {
      noFcc.est += acc.est;
      noFcc.moeSq += acc.moeSq;
    }
    if (acc.est <= 0) continue;
    languages.push({
      code,
      name: info?.name ?? code,
      censusLabel: info?.censusLabel ?? code,
      isGroup: info?.isGroup ?? code.startsWith("grp_"),
      estimate: fromAcc(acc),
      coveredByCurrentPhoneAlerts: code === "es",
      fccTemplateLanguage: fcc,
      supportedByLastMile: opts.languageConfigs.has(code),
      splitMethod: info?.splitMethod ?? "direct",
    });
  }
  languages.sort((a, b) => b.estimate.estimate - a.estimate.estimate || a.code.localeCompare(b.code));
  const lepNoFccTemplate = fromAcc(noFcc);

  const warnings: string[] = [];
  if (languages.some((l) => l.estimate.estimate < 100)) warnings.push(SMALL_COUNT_WARNING);
  warnings.push(...(opts.extraWarnings ?? []));
  if (hits.length > 0 && hhMissing > 0) warnings.push(HOUSEHOLDS_UNAVAILABLE_WARNING);
  if (polygonAreaM2 > 0 && coveredAreaM2 / polygonAreaM2 < COVERAGE_THRESHOLD) {
    warnings.push(outsideDataWarning(100 * (1 - coveredAreaM2 / polygonAreaM2), opts.level));
  }

  return {
    contractVersion: CONTRACT_VERSION,
    mode: opts.mode,
    level: opts.level,
    unitsIntersected: hits.length,
    polygonAreaKm2: Math.round((polygonAreaM2 / 1e6) * 100) / 100,
    totals: {
      population5plus: fromAcc(pop5),
      lepAll: fromAcc(lepAll),
      lepSpanish: fromAcc(es),
      lepOtherThanSpanish: otherThanSpanish,
      lepNoFccTemplate,
    },
    templateGapShare: otherThanSpanish.estimate > 0 ? Math.min(1, noFcc.est / Math.max(0, lepAll.est - es.est)) : null,
    // Reported as a total only, never per language. Null (never a partial sum) when any intersected unit lacks B16002.
    households:
      hits.length > 0 && hhMissing === 0
        ? {
            limitedEnglishHouseholds: fromAcc(hhLimited),
            totalHouseholds: fromAcc(hhTotal),
            table: "B16002",
            note: HOUSEHOLDS_NOTE,
          }
        : null,
    languages,
    tableUsed: opts.tableUsed,
    dataVintage: opts.dataVintage,
    disclaimer: COPY.impactDisclaimer,
    warnings,
  };
}

/** Units endpoint: each intersected unit's geometry with geoid, name, fraction, lepShare and allocated lepOtherThanSpanish. */
export function computeImpactUnits(polygon: Geometry, units: TractFeature[]): FeatureCollection {
  const { hits } = intersectUnits(polygon, units);
  return {
    type: "FeatureCollection",
    features: hits.map(({ unit, fraction, inter }) => {
      const p = unit.properties;
      // Tract geoids are 11 digits, county geoids 5. County units are clipped to the warning polygon (A-018);
      // `inter` is the unit-inside-polygon part. If it is unusable, keep the original geometry (level stays "county").
      const level: "tract" | "county" = p.geoid.length <= 5 ? "county" : "tract";
      const geometry = level === "county" && inter?.geometry ? (inter.geometry as unknown as Geometry) : unit.geometry;
      const es = p.lep.es?.[0] ?? 0;
      return {
        type: "Feature" as const,
        geometry,
        properties: {
          level,
          geoid: p.geoid,
          name: p.name,
          fraction: Math.round(fraction * 10000) / 10000,
          lepShare: p.pop5[0] > 0 ? Math.round((p.lepAll[0] / p.pop5[0]) * 10000) / 10000 : 0,
          lepOtherThanSpanish: Math.round(fraction * Math.max(0, p.lepAll[0] - es)),
        },
      };
    }),
  };
}

const STATE_ABBR: Record<string, string> = { "34": "NJ", "36": "NY", "09": "CT", "42": "PA" };

/** Honest count label for the map units (A-018). Real counts; plain tract wording when no county rows. */
export function impactUnitsLabel(units: FeatureCollection): string {
  const nf = (n: number) => n.toLocaleString("en-US");
  let tracts = 0;
  let counties = 0;
  const states = new Set<string>();
  for (const f of units.features) {
    if (f.properties.level === "county") counties++;
    else {
      tracts++;
      const fips = String(f.properties.geoid ?? "").slice(0, 2);
      states.add(STATE_ABBR[fips] ?? "");
    }
  }
  if (counties === 0) return `${nf(tracts)} ${tracts === 1 ? "tract" : "tracts"}`;
  const names = [...states].filter(Boolean).sort().join("/");
  const countyPart = `${nf(counties)} county ${counties === 1 ? "estimate" : "estimates"}`;
  if (tracts === 0) return `${countyPart} (county level)`;
  const tractPart = `${nf(tracts)} ${names ? names + " " : ""}${tracts === 1 ? "tract" : "tracts"}`;
  return `${tractPart} plus county estimates${names ? ` outside ${names}` : ""}`;
}
