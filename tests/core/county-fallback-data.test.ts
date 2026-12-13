// A-014 acceptance against the real generated data (data/census/counties-us.geojson + tracts-36.geojson).
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { ImpactResultSchema, ImpactUnitsResponseSchema, type Geometry } from "@/contracts";
import { loadCensusMeta, loadCounties } from "@/core/geo/loadTracts";
import { COUNTY_LEVEL_WARNING, COUNTY_SPLIT_WARNING } from "@/core/geo/fallback";

const { POST: postImpact } = await import("@/app/api/impact/route");
const { POST: postUnits } = await import("@/app/api/impact/units/route");

function square(x0: number, y0: number, size: number): Geometry {
  return {
    type: "Polygon",
    coordinates: [[[x0, y0], [x0 + size, y0], [x0 + size, y0 + size], [x0, y0 + size], [x0, y0]]],
  };
}

function req(path: string, body: unknown) {
  return new NextRequest(`http://localhost:3000${path}`, {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  });
}

// Inside Harris County, TX (Houston), well away from county lines.
const HOUSTON = square(-95.45, 29.68, 0.1);
// Queens, NY (tract data state).
const QUEENS = square(-73.85, 40.72, 0.02);

describe("county fallback data", () => {
  it("meta.json enables the county fallback and records its sources", () => {
    const meta = loadCensusMeta() as unknown as {
      countyFallback: boolean;
      counties: { file: string; sources: Record<string, string>; unitCount: number };
    };
    expect(typeof meta.countyFallback).toBe("boolean");
    expect(meta.counties.file).toBe("counties-us.geojson");
    expect(meta.counties.sources.boundaries).toMatch(/^https:\/\/www2\.census\.gov\/geo\/tiger\/GENZ2024\/shp\/cb_2024_us_county_20m\.zip$/);
    expect(meta.counties.sources.c16001).toMatch(/acsdt5y2024-c16001\.dat$/);
    expect(loadCounties()).toHaveLength(meta.counties.unitCount);
  });

  it("a Texas polygon returns a county-level impact with estimates and MOE", async () => {
    const res = await postImpact(req("/api/impact", { geometry: HOUSTON, mode: "live" }));
    expect(res.status).toBe(200);
    const r = ImpactResultSchema.parse(await res.json());
    expect(r.level).toBe("county");
    expect(r.unitsIntersected).toBe(1);
    expect(r.warnings).toContain(COUNTY_LEVEL_WARNING);
    expect(r.warnings).toContain(COUNTY_SPLIT_WARNING);
    expect(r.totals.lepAll.estimate).toBeGreaterThan(0);
    expect(r.totals.lepAll.moe).toBeGreaterThan(0);
    expect(r.totals.lepOtherThanSpanish.estimate).toBeGreaterThan(0);
    const vi = r.languages.find((l) => l.code === "vi");
    expect(vi?.estimate.estimate).toBeGreaterThan(0);
    expect(vi?.estimate.moe).toBeGreaterThan(0);
  });

  it("the units endpoint returns the Texas county at county level", async () => {
    const res = await postUnits(req("/api/impact/units", { geometry: HOUSTON, mode: "live" }));
    expect(res.status).toBe(200);
    const body = ImpactUnitsResponseSchema.parse(await res.json());
    expect(body.level).toBe("county");
    expect(body.units.features.map((f) => f.properties?.geoid)).toEqual(["48201"]);
  });

  it("a county-level polygon that is partly off the map uses county wording in the coverage warning", async () => {
    // Half over Harris County, half far out in the Gulf of Mexico.
    const res = await postImpact(req("/api/impact", { geometry: square(-95.0, 28.6, 0.6), mode: "live" }));
    const r = ImpactResultSchema.parse(await res.json());
    expect(r.level).toBe("county");
    const w = r.warnings.find((x) => x.includes("has no Census"));
    expect(w).toMatch(/^(About \d+%|Under 1%) of the warning area has no Census county \(often water/);
    expect(w).not.toContain("Census tract");
  });

  it("the Ida demo polygon reports about 12% uncovered, not a bare 'beyond the data' claim", async () => {
    const res = await postImpact(req("/api/impact", { alertId: "demo-ida-nyc-2021", mode: "demo" }));
    const r = ImpactResultSchema.parse(await res.json());
    const w = r.warnings.find((x) => x.includes("has no Census"));
    // The unit label matches the actual level (the demo polygon reaches outside NY, so it reports county).
    expect(w).toMatch(new RegExp(`^About \\d+% of the warning area has no Census ${r.level} \\(often water; may also be outside the loaded states\\)\\.$`));
    const pct = Number(/About (\d+)%/.exec(w!)![1]);
    expect(pct).toBeGreaterThanOrEqual(5);
    expect(pct).toBeLessThanOrEqual(20);
    expect(r.warnings.join(" ")).not.toContain("beyond the available Census data");
  });

  it("New York still uses tracts", async () => {
    const res = await postImpact(req("/api/impact", { geometry: QUEENS, mode: "live" }));
    const r = ImpactResultSchema.parse(await res.json());
    expect(r.level).toBe("tract");
    expect(r.unitsIntersected).toBeGreaterThan(1);
    expect(r.warnings).not.toContain(COUNTY_LEVEL_WARNING);
  });
});
