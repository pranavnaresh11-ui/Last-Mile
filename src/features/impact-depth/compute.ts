/**
 * Pure computations for the impact-depth features (no fs, no fetch). Tested in tests/ui/impact-depth.test.ts.
 */
import type { Estimate } from "@/contracts";
import type { AgeDisabilityRecord, EstMoe } from "./acsSum";
import { coefficientOfVariation, reliabilityOf, type UnitUncertainty } from "./reliability";

/** Minimal shape of an intersected Census unit (matches core/geo's Intersected without importing server code). */
export interface DepthHit {
  fraction: number;
  unit: { properties: { geoid: string; pop5: EstMoe; lepAll: EstMoe } };
}

export function uncertaintyForHits(hits: DepthHit[]): UnitUncertainty[] {
  return hits.map(({ unit }) => {
    const [est, moe] = unit.properties.lepAll;
    return {
      geoid: unit.properties.geoid,
      lepAll: [est, moe],
      cv: coefficientOfVariation(est, moe),
      reliability: reliabilityOf(est, moe),
    };
  });
}

export interface AgeDisabilityTotals {
  population: Estimate;
  age65: Estimate;
  civilianNoninstitutionalized: Estimate;
  disability: Estimate;
  disability65: Estimate;
}

export type AgeDisabilityResult =
  | {
      available: true;
      totals: AgeDisabilityTotals;
      unitsUsed: number;
      /** Populated units in the area with no age/disability record (e.g. county units outside New York). Not included. */
      unitsMissing: number;
      /** Share of the area's people age 5+ (area-weighted, from the language table) that the totals cover. */
      coverageShare: number;
    }
  | { available: false; reason: string };

function toEstimate(est: number, moe: number): Estimate {
  const e = Math.max(0, est);
  const m = Math.max(0, moe);
  return { estimate: Math.round(e), moe: Math.round(m), low: Math.round(Math.max(0, e - m)), high: Math.round(e + m) };
}

export const AGE_DISABILITY_NOT_LOADED = "Age and disability data is not loaded on this server.";
export const AGE_DISABILITY_OUTSIDE =
  "Age and disability measures are loaded only for New York State Census tracts, and this area has none.";
export const AGE_DISABILITY_NO_UNITS = "No Census tracts intersect this area.";

/**
 * Area-weighted totals, the same method as the language counts: each tract's estimate times the share of its area
 * inside the warning, summed; MOE combined as root sum of squares. Populated units with no age/disability record (for
 * example county units outside New York) are left out and counted in unitsMissing/coverageShare, so the UI can say
 * exactly what the totals cover. Not available when no populated unit has a record.
 */
export function aggregateAgeDisability(
  hits: DepthHit[],
  records: Readonly<Record<string, AgeDisabilityRecord>> | null,
): AgeDisabilityResult {
  if (!records) return { available: false, reason: AGE_DISABILITY_NOT_LOADED };
  if (hits.length === 0) return { available: false, reason: AGE_DISABILITY_NO_UNITS };
  const keys = ["pop", "age65", "cni", "dis", "dis65"] as const;
  const acc = Object.fromEntries(keys.map((k) => [k, { est: 0, sq: 0 }])) as Record<(typeof keys)[number], { est: number; sq: number }>;
  let used = 0;
  let missing = 0;
  let pop5All = 0;
  let pop5Covered = 0;
  for (const { fraction, unit } of hits) {
    const rec = records[unit.properties.geoid];
    const pop5 = fraction * unit.properties.pop5[0];
    pop5All += pop5;
    if (!rec) {
      // Zero-population shapes (offshore water tracts) have no ACS row and add nothing.
      if (unit.properties.pop5[0] > 0) missing++;
      continue;
    }
    used++;
    pop5Covered += pop5;
    for (const k of keys) {
      const [e, m] = rec[k];
      acc[k].est += fraction * e;
      acc[k].sq += (fraction * m) ** 2;
    }
  }
  if (used === 0) return { available: false, reason: missing > 0 ? AGE_DISABILITY_OUTSIDE : AGE_DISABILITY_NO_UNITS };
  const est = (k: (typeof keys)[number]) => toEstimate(acc[k].est, Math.sqrt(acc[k].sq));
  return {
    available: true,
    unitsUsed: used,
    unitsMissing: missing,
    coverageShare: pop5All > 0 ? Math.min(1, pop5Covered / pop5All) : 1,
    totals: {
      population: est("pop"),
      age65: est("age65"),
      civilianNoninstitutionalized: est("cni"),
      disability: est("dis"),
      disability65: est("dis65"),
    },
  };
}
