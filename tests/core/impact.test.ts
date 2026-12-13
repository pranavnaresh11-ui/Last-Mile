import { area, polygon } from "@turf/turf";
import { describe, expect, it } from "vitest";
import { FCC_TEMPLATE_LANGUAGE_CODES } from "@/core/geo/languageCodes";
import { ImpactResultSchema, type Geometry } from "@/contracts";
import {
  computeImpact,
  computeImpactUnits,
  outsideDataWarning,
  SMALL_COUNT_WARNING,
  toEstimate,
  type ImpactOptions,
} from "@/core/geo/impact";
import type { EstMoe, LanguageInfo, TractFeature } from "@/core/geo/types";

function square(x0: number, y0: number, size: number): Geometry {
  return {
    type: "Polygon",
    coordinates: [[[x0, y0], [x0 + size, y0], [x0 + size, y0 + size], [x0, y0 + size], [x0, y0]]],
  };
}

function tract(geoid: string, geometry: Geometry, pop5: EstMoe, lepAll: EstMoe, lep: Record<string, EstMoe>): TractFeature {
  const areaM2 = area(polygon(geometry.coordinates as number[][][]));
  return { type: "Feature", geometry, properties: { geoid, name: geoid, areaM2, pop5, lepAll, lep } };
}

const info = (name: string, fcc: boolean, isGroup = false): LanguageInfo => ({
  name,
  censusLabel: `${name}: Speak English less than "very well"`,
  isGroup,
  fccTemplateLanguage: fcc,
  splitMethod: "direct",
});

const LANGUAGE_INFO: Record<string, LanguageInfo> = {
  es: info("Spanish", true),
  zh: info("Chinese", true),
  vi: info("Vietnamese", true),
  bn: info("Bengali", false),
  grp_west_african: info("Yoruba, Twi, Igbo, or other languages of Western Africa", false, true),
};

const OPTS: ImpactOptions = {
  languageConfigs: new Set(["bn"]),
  level: "tract",
  dataVintage: "ACS 2020-2024 5-year",
  tableUsed: "C16001+B16001_puma_split",
  mode: "demo",
  languageInfo: LANGUAGE_INFO,
};

// Two adjacent 0.01-degree tracts near NYC.
const A = tract("A", square(-73.9, 40.7, 0.01), [5000, 400], [1200, 150], {
  es: [500, 90],
  zh: [200, 60],
  bn: [300, 30],
  grp_west_african: [150, 50],
  vi: [50, 20],
});
const B = tract("B", square(-73.89, 40.7, 0.01), [3000, 300], [800, 120], {
  es: [300, 70],
  bn: [200, 40],
});
const UNITS = [A, B];

function within(actual: number, expected: number, tol: number) {
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(Math.abs(expected) * tol + 0.5);
}

describe("computeImpact", () => {
  it("a polygon that fully covers one tract returns that tract's numbers (within 0.5%)", () => {
    const r = computeImpact(square(-73.9005, 40.6995, 0.0105), [A], OPTS);
    expect(r.unitsIntersected).toBe(1);
    within(r.totals.population5plus.estimate, 5000, 0.005);
    within(r.totals.lepAll.estimate, 1200, 0.005);
    within(r.totals.lepSpanish.estimate, 500, 0.005);
    within(r.languages.find((l) => l.code === "bn")!.estimate.estimate, 300, 0.005);
    expect(() => ImpactResultSchema.parse(r)).not.toThrow();
  });

  it("a polygon covering about half a tract returns about half (within 5%)", () => {
    const westHalf: Geometry = {
      type: "Polygon",
      coordinates: [[[-73.91, 40.69], [-73.895, 40.69], [-73.895, 40.72], [-73.91, 40.72], [-73.91, 40.69]]],
    };
    const r = computeImpact(westHalf, [A], OPTS);
    within(r.totals.population5plus.estimate, 2500, 0.05);
    within(r.totals.lepAll.estimate, 600, 0.05);
  });

  it("Spanish never appears in lepOtherThanSpanish", () => {
    const r = computeImpact(square(-73.91, 40.69, 0.05), UNITS, OPTS);
    expect(r.totals.lepAll.estimate).toBe(2000);
    expect(r.totals.lepSpanish.estimate).toBe(800);
    expect(r.totals.lepOtherThanSpanish.estimate).toBe(1200);
    expect(r.languages.find((l) => l.code === "es")?.coveredByCurrentPhoneAlerts).toBe(true);
  });

  it("lepNoFccTemplate excludes every FCC template language", () => {
    const r = computeImpact(square(-73.91, 40.69, 0.05), UNITS, OPTS);
    // bn (300 + 200) + grp_west_african (150); es, zh and vi are FCC languages.
    expect(r.totals.lepNoFccTemplate.estimate).toBe(650);
    for (const l of r.languages) {
      expect(l.fccTemplateLanguage).toBe(FCC_TEMPLATE_LANGUAGE_CODES.has(l.code));
    }
    expect(r.templateGapShare).toBeCloseTo(650 / 1200, 6);
  });

  it("an empty intersection returns zeros and leaves level unchanged", () => {
    const r = computeImpact(square(-100, 30, 0.01), UNITS, OPTS);
    expect(r.level).toBe("tract");
    expect(r.unitsIntersected).toBe(0);
    expect(r.totals.lepAll).toEqual({ estimate: 0, moe: 0, low: 0, high: 0 });
    expect(r.languages).toEqual([]);
    expect(r.templateGapShare).toBeNull();
    expect(r.warnings).toContain(outsideDataWarning(100, "tract"));
  });

  it("combines MOE as root-sum-square (hand-computed example)", () => {
    const r = computeImpact(square(-73.91, 40.69, 0.05), UNITS, OPTS);
    // bn: sqrt(30^2 + 40^2) = 50
    expect(r.languages.find((l) => l.code === "bn")!.estimate).toEqual({ estimate: 500, moe: 50, low: 450, high: 550 });
    // lepAll: sqrt(150^2 + 120^2) = 192.09; es: sqrt(90^2 + 70^2) = 114.02
    expect(r.totals.lepAll.moe).toBe(192);
    // lepOtherThanSpanish MOE: sqrt(192.09^2 + 114.02^2) = 223.38
    expect(r.totals.lepOtherThanSpanish.moe).toBe(223);
    // lepNoFccTemplate MOE: sqrt(30^2 + 40^2 + 50^2) = 70.71
    expect(r.totals.lepNoFccTemplate.moe).toBe(71);
  });

  it("sorts languages by estimate, flags Last Mile support, and warns on small counts", () => {
    const r = computeImpact(square(-73.91, 40.69, 0.05), UNITS, OPTS);
    const codes = r.languages.map((l) => l.code);
    expect(codes).toEqual(["es", "bn", "zh", "grp_west_african", "vi"]);
    expect(r.languages.find((l) => l.code === "bn")?.supportedByLastMile).toBe(true);
    expect(r.languages.find((l) => l.code === "zh")?.supportedByLastMile).toBe(false);
    expect(r.warnings).toContain(SMALL_COUNT_WARNING);
    expect(r.warnings.some((w) => w.includes("has no Census tract"))).toBe(true); // the polygon is much larger than the two tracts
  });

  it("does not warn about coverage when the polygon lies inside the data", () => {
    const r = computeImpact(square(-73.899, 40.701, 0.005), [A], OPTS);
    expect(r.warnings.some((w) => w.includes("has no Census"))).toBe(false);
  });

  it("reports the real uncovered percentage for a half-covered polygon", () => {
    // Polygon spans x in [-73.905, -73.895]; tract A covers [-73.9, -73.89], so about half is covered.
    const r = computeImpact(square(-73.905, 40.7, 0.01), [A], OPTS);
    const w = r.warnings.find((x) => x.includes("has no Census"))!;
    const pct = Number(/About (\d+)%/.exec(w)![1]);
    expect(pct).toBeGreaterThanOrEqual(49);
    expect(pct).toBeLessThanOrEqual(51);
    expect(w).toBe(`About ${pct}% of the warning area has no Census tract (often water; may also be outside the loaded states).`);
  });

  it("does not warn at 95% coverage or more", () => {
    // 4% of the polygon's width lies outside the tract.
    const r = computeImpact(square(-73.9004, 40.7, 0.01), [A], OPTS);
    expect(r.warnings.some((w) => w.includes("has no Census"))).toBe(false);
  });

  it("says county for county-level results", () => {
    const r = computeImpact(square(-100, 30, 0.01), UNITS, { ...OPTS, level: "county" });
    expect(r.warnings).toContain(outsideDataWarning(100, "county"));
    expect(r.warnings.some((w) => w.includes("Census tract"))).toBe(false);
  });

  it("outsideDataWarning rounds to a whole number and never shows 0%", () => {
    expect(outsideDataWarning(11.6, "tract")).toContain("About 12%");
    expect(outsideDataWarning(0.3, "tract")).toContain("Under 1%");
    expect(outsideDataWarning(0.3, "tract")).not.toContain("0%");
  });

  it("toEstimate clamps low at zero and rounds at output time", () => {
    expect(toEstimate(10.4, 20.6)).toEqual({ estimate: 10, moe: 21, low: 0, high: 31 });
  });
});

describe("computeImpactUnits", () => {
  it("returns each intersected unit with fraction, lepShare and allocated lepOtherThanSpanish", () => {
    const westHalf: Geometry = {
      type: "Polygon",
      coordinates: [[[-73.91, 40.69], [-73.895, 40.69], [-73.895, 40.72], [-73.91, 40.72], [-73.91, 40.69]]],
    };
    const fc = computeImpactUnits(westHalf, UNITS);
    expect(fc.features).toHaveLength(1);
    const p = fc.features[0]!.properties;
    expect(p.geoid).toBe("A");
    expect(p.fraction as number).toBeCloseTo(0.5, 1);
    expect(p.lepShare).toBe(0.24);
    within(p.lepOtherThanSpanish as number, 350, 0.05);
  });
});
