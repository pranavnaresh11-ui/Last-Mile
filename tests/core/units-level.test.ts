import { area, bbox, polygon as turfPolygon } from "@turf/turf";
import { describe, expect, it } from "vitest";
import type { Geometry } from "@/contracts";
import { computeImpactUnits, impactUnitsLabel } from "@/core/geo/impact";
import type { TractFeature } from "@/core/geo/types";

const sq = (x0: number, y0: number, x1: number, y1: number) => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
  [x0, y0],
];

function unit(geoid: string, ring: number[][]): TractFeature {
  return {
    type: "Feature",
    geometry: { type: "Polygon", coordinates: [ring] } as unknown as Geometry,
    properties: {
      geoid,
      name: geoid,
      areaM2: area(turfPolygon([ring])),
      pop5: [1000, 10],
      lepAll: [200, 10],
      lep: { es: [100, 5] },
    },
  };
}

const warningRing = sq(0, 0, 2, 2);
const warning = { type: "Polygon", coordinates: [warningRing] } as unknown as Geometry;
const tract = unit("36061000100", sq(0, 0, 1, 1));
const county = unit("34003", sq(1, 1, 5, 5)); // extends well beyond the warning

describe("computeImpactUnits level + clipping (A-018)", () => {
  const fc = computeImpactUnits(warning, [tract, county]);
  it("flags every feature with its level", () => {
    expect(fc.features).toHaveLength(2);
    for (const f of fc.features) expect(["tract", "county"]).toContain(f.properties.level);
    expect(fc.features.find((f) => f.properties.geoid === "36061000100")?.properties.level).toBe("tract");
    expect(fc.features.find((f) => f.properties.geoid === "34003")?.properties.level).toBe("county");
  });
  it("clips county geometry to the warning polygon; tract geometry untouched", () => {
    const c = fc.features.find((f) => f.properties.level === "county")!;
    const feat = { type: "Feature" as const, properties: {}, geometry: c.geometry as never };
    const [x0, y0, x1, y1] = bbox(feat);
    expect(x0).toBeGreaterThanOrEqual(1 - 1e-9);
    expect(y0).toBeGreaterThanOrEqual(1 - 1e-9);
    expect(x1).toBeLessThanOrEqual(2 + 1e-9);
    expect(y1).toBeLessThanOrEqual(2 + 1e-9);
    expect(area(feat)).toBeLessThanOrEqual(area(turfPolygon([warningRing])) + 1);
    expect(area(feat)).toBeLessThan(county.properties.areaM2);
    expect(fc.features.find((f) => f.properties.level === "tract")?.geometry).toEqual(tract.geometry);
  });
});

describe("impactUnitsLabel", () => {
  it("with county fallback rows", () => {
    expect(impactUnitsLabel(computeImpactUnits(warning, [tract, county]))).toBe(
      "1 NY tract plus county estimates outside NY",
    );
  });
  it("plain wording without fallback", () => {
    expect(impactUnitsLabel(computeImpactUnits(warning, [tract]))).toBe("1 tract");
  });
  it("uses real counts", () => {
    const features = [
      ...Array.from({ length: 2385 }, (_, i) => ({ properties: { level: "tract", geoid: `36${String(i).padStart(9, "0")}` } })),
      { properties: { level: "county", geoid: "34003" } },
    ];
    const label = impactUnitsLabel({ type: "FeatureCollection", features } as never);
    expect(label).toBe("2,385 NY tracts plus county estimates outside NY");
  });
});
