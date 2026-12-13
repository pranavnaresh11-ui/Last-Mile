import { area, polygon } from "@turf/turf";
import { describe, expect, it } from "vitest";
import { GapSummarySchema, ImpactResultSchema, type Geometry } from "@/contracts";
import {
  combineLevels,
  computeGapSummary,
  computeImpactWithFallback,
  COUNTY_LEVEL_WARNING,
  MIXED_LEVEL_WARNING,
  selectUnits,
  type CensusUnits,
  type FallbackOptions,
} from "@/core/geo/fallback";
import { computeImpact, intersectUnits, mergeHits } from "@/core/geo/impact";
import type { EstMoe, LanguageInfo, TractFeature } from "@/core/geo/types";

function square(x0: number, y0: number, size: number): Geometry {
  return {
    type: "Polygon",
    coordinates: [[[x0, y0], [x0 + size, y0], [x0 + size, y0 + size], [x0, y0 + size], [x0, y0]]],
  };
}

function unit(geoid: string, geometry: Geometry, pop5: EstMoe, lepAll: EstMoe, lep: Record<string, EstMoe>): TractFeature {
  const areaM2 = area(polygon(geometry.coordinates as number[][][]));
  return { type: "Feature", geometry, properties: { geoid, name: geoid, areaM2, pop5, lepAll, lep } };
}

const info = (name: string, fcc: boolean): LanguageInfo => ({
  name,
  censusLabel: `${name}: Speak English less than "very well"`,
  isGroup: false,
  fccTemplateLanguage: fcc,
  splitMethod: "direct",
});

const OPTS: FallbackOptions = {
  languageConfigs: new Set(),
  dataVintage: "ACS 2020-2024 5-year",
  tableUsed: "C16001+B16001_puma_split",
  mode: "live",
  languageInfo: { es: info("Spanish", true), vi: info("Vietnamese", true), bn: info("Bengali", false) },
  tractWarnings: ["tract split note"],
  countyWarnings: ["county split note"],
};

// New York (36) has tracts; New Jersey (34) and Texas (48) only have counties.
const NY_TRACT = unit("36047000100", square(-73.9, 40.7, 0.01), [5000, 400], [1200, 150], { es: [500, 90], bn: [300, 30] });
const NY_COUNTY = unit("36047", square(-73.95, 40.65, 0.1), [900000, 0], [200000, 2000], { es: [80000, 1500] });
const NJ_COUNTY = unit("34017", square(-74.05, 40.65, 0.1), [600000, 0], [100000, 1500], { es: [60000, 1200], bn: [2000, 300] });
const TX_COUNTY = unit("48201", square(-95.5, 29.6, 0.2), [4000000, 0], [800000, 9000], {
  es: [700000, 8000],
  vi: [50000, 3000],
  bn: [4000, 600],
});

const DATA: CensusUnits = {
  tracts: [NY_TRACT],
  counties: [NY_COUNTY, NJ_COUNTY, TX_COUNTY],
  tractStates: new Set(["36"]),
};

describe("selectUnits (tract or county routing)", () => {
  it("uses tracts for a polygon only in a tract state", () => {
    const s = selectUnits(square(-73.899, 40.701, 0.005), DATA);
    expect(s.level).toBe("tract");
    expect(s.units).toEqual([NY_TRACT]);
  });

  it("uses counties for a polygon outside every tract state", () => {
    const s = selectUnits(square(-95.45, 29.65, 0.05), DATA);
    expect(s.level).toBe("county");
    expect(s.units.map((u) => u.properties.geoid)).toEqual(["48201"]);
  });

  it("mixes tracts and out-of-state counties, never the tract state's own counties", () => {
    const s = selectUnits(square(-74.0, 40.69, 0.11), DATA);
    expect(s.level).toBe("mixed");
    expect(s.units.map((u) => u.properties.geoid).sort()).toEqual(["34017", "36047000100"]);
  });

  it("falls back to tracts only when no county file is loaded", () => {
    const s = selectUnits(square(-95.45, 29.65, 0.05), { ...DATA, counties: [] });
    expect(s.level).toBe("tract");
  });
});

describe("computeImpactWithFallback", () => {
  it("labels a non-tract-state polygon county level, lower precision, with estimates and MOE", () => {
    const { result, unitLevel } = computeImpactWithFallback(square(-95.5, 29.6, 0.1), DATA, OPTS);
    expect(unitLevel).toBe("county");
    expect(result.level).toBe("county");
    expect(result.warnings).toContain(COUNTY_LEVEL_WARNING);
    expect(result.warnings).toContain("county split note");
    expect(result.warnings).not.toContain("tract split note");
    // A quarter of the county by area (planar squares are close enough at this size).
    expect(result.totals.lepAll.estimate).toBeGreaterThan(190000);
    expect(result.totals.lepAll.estimate).toBeLessThan(210000);
    expect(result.totals.lepAll.moe).toBeGreaterThan(0);
    expect(result.totals.lepOtherThanSpanish.moe).toBeGreaterThan(0);
    expect(() => ImpactResultSchema.parse(result)).not.toThrow();
  });

  it("keeps tract results identical to the plain tract engine", () => {
    const poly = square(-73.9005, 40.6995, 0.0105);
    const { result } = computeImpactWithFallback(poly, DATA, OPTS);
    const plain = computeImpact(poly, [NY_TRACT], { ...OPTS, level: "tract", extraWarnings: ["tract split note"] });
    expect(result).toEqual(plain);
  });

  it("labels a mixed area with the coarser level and a mixed warning", () => {
    const { result, unitLevel } = computeImpactWithFallback(square(-74.0, 40.69, 0.11), DATA, OPTS);
    expect(unitLevel).toBe("mixed");
    expect(result.level).toBe("county");
    expect(result.warnings).toContain(MIXED_LEVEL_WARNING);
  });

  it("returns level none when nothing intersects", () => {
    const { result, unitLevel } = computeImpactWithFallback(square(-60, 20, 0.1), DATA, OPTS);
    expect(unitLevel).toBe("none");
    expect(result.level).toBe("none");
    expect(result.unitsIntersected).toBe(0);
  });
});

describe("mergeHits", () => {
  it("counts a unit once when two polygons overlap it", () => {
    const a = intersectUnits(square(-95.5, 29.6, 0.1), [TX_COUNTY]).hits;
    const b = intersectUnits(square(-95.45, 29.6, 0.1), [TX_COUNTY]).hits;
    const merged = mergeHits([a, b]);
    expect(merged).toHaveLength(1);
    // Union is 0.15 x 0.1 of a 0.2 x 0.2 county: about 0.375, not 0.5.
    expect(merged[0]!.fraction).toBeGreaterThan(0.36);
    expect(merged[0]!.fraction).toBeLessThan(0.39);
  });
});

describe("combineLevels", () => {
  it("combines per-alert levels", () => {
    expect(combineLevels([])).toBe("none");
    expect(combineLevels(["none"])).toBe("none");
    expect(combineLevels(["tract", "tract"])).toBe("tract");
    expect(combineLevels(["county", "none"])).toBe("county");
    expect(combineLevels(["tract", "county"])).toBe("mixed");
    expect(combineLevels(["mixed"])).toBe("mixed");
  });
});

describe("computeGapSummary", () => {
  const base = { computedAt: "2026-12-13T12:00:00.000Z" };

  it("does not double count identical overlapping alerts", () => {
    const one = computeGapSummary({ ...base, polygons: [square(-95.5, 29.6, 0.1)], activeAlertsConsidered: 1 }, DATA, OPTS);
    const two = computeGapSummary(
      { ...base, polygons: [square(-95.5, 29.6, 0.1), square(-95.5, 29.6, 0.1)], activeAlertsConsidered: 2 },
      DATA,
      OPTS,
    );
    expect(two.lepOtherThanSpanish).toEqual(one.lepOtherThanSpanish);
    expect(two.lepNoFccTemplate).toEqual(one.lepNoFccTemplate);
    expect(two.alertsWithImpact).toBe(2);
    expect(two.level).toBe("county");
    expect(() => GapSummarySchema.parse(two)).not.toThrow();
  });

  it("sums lepOtherThanSpanish and lepNoFccTemplate across separate alerts and reports mixed levels", () => {
    const g = computeGapSummary(
      { ...base, polygons: [square(-73.9005, 40.6995, 0.0105), square(-95.5, 29.6, 0.2)], activeAlertsConsidered: 3 },
      DATA,
      OPTS,
    );
    expect(g.level).toBe("mixed");
    expect(g.activeAlertsConsidered).toBe(3);
    expect(g.alertsWithImpact).toBe(2);
    // NY tract: 1200 - 500 = 700 other than Spanish, bn 300 no-FCC. TX county: 800000 - 700000, bn 4000.
    expect(Math.abs(g.lepOtherThanSpanish.estimate - 100700)).toBeLessThanOrEqual(5);
    expect(Math.abs(g.lepNoFccTemplate.estimate - 4300)).toBeLessThanOrEqual(2);
    expect(g.lepNoFccTemplate.moe).toBeGreaterThan(0);
    expect(g.note).toContain("2 of 3");
  });

  it("returns zeros and level none with no alert areas", () => {
    const g = computeGapSummary({ ...base, polygons: [], activeAlertsConsidered: 0, extraNotes: ["x"] }, DATA, OPTS);
    expect(g.level).toBe("none");
    expect(g.lepOtherThanSpanish).toEqual({ estimate: 0, moe: 0, low: 0, high: 0 });
    expect(g.note.endsWith("x")).toBe(true);
    expect(() => GapSummarySchema.parse(g)).not.toThrow();
  });
});
