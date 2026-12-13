// County fallback (BUILD_SPEC 8.3 step 8, task A-014). Pure: data is passed in, nothing is fetched or read.
//
// Tract data exists only for the states in data/census/meta.json `states`. Everywhere else the engine uses the
// nationwide county file. A polygon is routed by the states it actually touches (exact intersection with counties):
//   only tract states -> tracts (level "tract")
//   no tract state    -> counties (level "county", labeled lower precision)
//   both              -> tracts inside tract states + counties elsewhere ("mixed"; ImpactResult.level says "county",
//                        the coarser of the two, with a warning)
import type { GapSummary, Geometry, ImpactResult } from "@/contracts";
import { CONTRACT_VERSION } from "@/contracts";
import { aggregateHits, intersectUnits, mergeHits, toEstimate, type ImpactOptions, type Intersected } from "./impact";
import type { TractFeature } from "./types";

export const COUNTY_LEVEL_WARNING =
  "Lower precision: county-level estimate. Tract data is not loaded for this area, so people are assumed to be spread evenly across each county's land area.";
export const MIXED_LEVEL_WARNING =
  "Lower precision: part of this area uses county-level estimates because tract data is not loaded for every state it touches.";
export const COUNTY_SPLIT_WARNING =
  "County language groups (C16001) were split into detailed languages using PUMA-level shares (B16001) weighted by tract counts; split margins of error are approximations.";

export type UnitLevel = "tract" | "county" | "mixed" | "none";

export interface CensusUnits {
  tracts: TractFeature[];
  /** Nationwide county units (empty if the county fallback is not built). */
  counties: TractFeature[];
  /** State FIPS codes that have tract data. */
  tractStates: ReadonlySet<string>;
}

const stateOf = (unit: TractFeature) => unit.properties.geoid.slice(0, 2);

/** Pick the Census units for one polygon. See the header comment for the rule. */
export function selectUnits(polygon: Geometry, data: CensusUnits): { level: UnitLevel; units: TractFeature[] } {
  if (data.counties.length === 0) {
    return { level: data.tracts.length > 0 ? "tract" : "none", units: data.tracts };
  }
  const countyHits = intersectUnits(polygon, data.counties).hits.map((h) => h.unit);
  const touched = new Set(countyHits.map(stateOf));
  if (touched.size === 0) {
    // The generalized county outlines can miss a sliver of coast that a detailed tract still covers.
    return { level: data.tracts.length > 0 ? "tract" : "none", units: data.tracts };
  }
  const outside = countyHits.filter((c) => !data.tractStates.has(stateOf(c)));
  const anyTractState = [...touched].some((s) => data.tractStates.has(s));
  if (outside.length === 0) return { level: "tract", units: data.tracts };
  if (!anyTractState) return { level: "county", units: outside };
  return { level: "mixed", units: [...data.tracts, ...outside] };
}

export interface FallbackOptions extends Omit<ImpactOptions, "level" | "extraWarnings"> {
  /** Warnings that apply whenever tract units are used (e.g. the PUMA split note). */
  tractWarnings: string[];
  /** Warnings that apply whenever county units are used. */
  countyWarnings: string[];
}

function levelWarnings(level: UnitLevel, opts: FallbackOptions): string[] {
  if (level === "tract") return opts.tractWarnings;
  if (level === "county") return [COUNTY_LEVEL_WARNING, ...opts.countyWarnings];
  if (level === "mixed") return [MIXED_LEVEL_WARNING, ...opts.tractWarnings, ...opts.countyWarnings];
  return [];
}

/** Impact for one polygon with tract-or-county routing. `unitLevel` keeps "mixed" for callers that can show it. */
export function computeImpactWithFallback(
  polygon: Geometry,
  data: CensusUnits,
  opts: FallbackOptions,
): { result: ImpactResult; unitLevel: UnitLevel } {
  const { level, units } = selectUnits(polygon, data);
  const { polygonAreaM2, hits } = intersectUnits(polygon, units);
  const unitLevel: UnitLevel = hits.length === 0 ? "none" : level;
  const result = aggregateHits(hits, polygonAreaM2, {
    ...opts,
    // ImpactResult.level has no "mixed": a mixed area is labeled with its coarser level, "county".
    level: unitLevel === "county" || unitLevel === "mixed" ? "county" : "tract",
    extraWarnings: levelWarnings(unitLevel, opts),
  });
  return { result: unitLevel === "none" ? { ...result, level: "none" } : result, unitLevel };
}

/** Units for the map, with the same routing. */
export function selectUnitHits(polygon: Geometry, data: CensusUnits): { level: UnitLevel; hits: Intersected[] } {
  const { level, units } = selectUnits(polygon, data);
  const { hits } = intersectUnits(polygon, units);
  return { level: hits.length === 0 ? "none" : level, hits };
}

/** Combine per-polygon levels into one GapSummary level. */
export function combineLevels(levels: UnitLevel[]): UnitLevel {
  const set = new Set(levels.filter((l) => l !== "none"));
  if (set.size === 0) return "none";
  if (set.size === 1) return [...set][0] ?? "none";
  return "mixed";
}

export interface GapSummaryInput {
  /** Area geometries of the active WEA-type alerts (one per alert that had one). */
  polygons: Geometry[];
  /** Active WEA-type alerts with an area (whether or not their geometry could be loaded). */
  activeAlertsConsidered: number;
  computedAt: string;
  /** Extra sentence(s) appended to the note, e.g. stale feed or alerts that could not be loaded. */
  extraNotes?: string[];
}

/**
 * Gap summary over many alert areas (A-014). Overlapping alerts are counted once: each unit's share is the union
 * of its intersections with all alert areas. Pure.
 */
export function computeGapSummary(input: GapSummaryInput, data: CensusUnits, opts: FallbackOptions): GapSummary {
  const hitLists: Intersected[][] = [];
  const levels: UnitLevel[] = [];
  let alertsWithImpact = 0;
  for (const polygon of input.polygons) {
    const { level, hits } = selectUnitHits(polygon, data);
    if (hits.length === 0) continue;
    alertsWithImpact++;
    levels.push(level);
    hitLists.push(hits);
  }
  const level = combineLevels(levels);
  const merged = mergeHits(hitLists);
  const totals =
    merged.length > 0
      ? aggregateHits(merged, 0, { ...opts, level: "tract", extraWarnings: [] }).totals
      : { lepOtherThanSpanish: toEstimate(0, 0), lepNoFccTemplate: toEstimate(0, 0) };

  const levelText =
    level === "tract"
      ? "Census tract level"
      : level === "county"
        ? "county level (lower precision)"
        : level === "mixed"
          ? "a mix of tract and county level (county parts are lower precision)"
          : "no Census units intersected";
  const note = [
    `Estimated people (age 5+) with potential language-access needs (speak English less than "very well") inside ${alertsWithImpact} of ${input.activeAlertsConsidered} active NWS alerts of a WEA template type with a mapped area; overlapping alert areas are counted once.`,
    `Estimates with 90% margins of error, ${opts.dataVintage}, ${levelText}; people are assumed to be spread evenly within each Census area.`,
    ...(input.extraNotes ?? []),
  ].join(" ");

  return {
    contractVersion: CONTRACT_VERSION,
    computedAt: input.computedAt,
    activeAlertsConsidered: input.activeAlertsConsidered,
    alertsWithImpact,
    lepOtherThanSpanish: totals.lepOtherThanSpanish,
    lepNoFccTemplate: totals.lepNoFccTemplate,
    level,
    note,
  };
}
