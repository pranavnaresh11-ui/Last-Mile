// Planned items "Tract uncertainty map" and "Age and disability measures" (slug impact-depth).
import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import type { Geometry } from "@/contracts";
import { recordFromColumns, sumEstMoe, type AgeDisabilityRecord } from "@/features/impact-depth/acsSum";
import {
  AGE_DISABILITY_NOT_LOADED,
  AGE_DISABILITY_NO_UNITS,
  AGE_DISABILITY_OUTSIDE,
  aggregateAgeDisability,
  uncertaintyForHits,
  type DepthHit,
} from "@/features/impact-depth/compute";
import { uncertaintyPopup } from "@/features/impact-depth/overlay";
import {
  coefficientOfVariation,
  formatCv,
  reliabilityCounts,
  reliabilityExpression,
  reliabilityOf,
  withUncertainty,
} from "@/features/impact-depth/reliability";
import { ImpactDepthResponseSchema } from "@/features/impact-depth/schema";

const { POST } = await import("@/app/api/impact/depth/route");

function hit(geoid: string, fraction: number, pop5: [number, number], lepAll: [number, number]): DepthHit {
  return { fraction, unit: { properties: { geoid, pop5, lepAll } } };
}

describe("uncertainty (coefficient of variation)", () => {
  it("computes CV from a 90% MOE", () => {
    expect(coefficientOfVariation(1000, 164.5)).toBeCloseTo(0.1, 10);
    expect(coefficientOfVariation(0, 14)).toBeNull();
  });
  it("buckets at 12% and 40%, and flags tiny estimates as unreliable", () => {
    expect(reliabilityOf(1000, 1.645 * 119)).toBe("high"); // CV 11.9%
    expect(reliabilityOf(1000, 1.645 * 120)).toBe("medium"); // CV 12%
    expect(reliabilityOf(1000, 1.645 * 400)).toBe("medium"); // CV 40%
    expect(reliabilityOf(1000, 1.645 * 401)).toBe("low");
    expect(reliabilityOf(99, 1)).toBe("tiny"); // small count, even with a tiny MOE
    expect(reliabilityOf(0, 14)).toBe("tiny");
  });
  it("formats CV honestly", () => {
    expect(formatCv(null)).toMatch(/not defined/);
    expect(formatCv(0.1234)).toBe("12%");
    expect(formatCv(25)).toBe("over 1000%");
  });
  it("maps hits to per-unit reliability and merges by geoid", () => {
    const u = uncertaintyForHits([hit("a", 1, [5000, 300], [1500, 200]), hit("b", 0.5, [100, 50], [0, 14])]);
    expect(u.map((x) => x.reliability)).toEqual(["high", "tiny"]);
    expect(reliabilityCounts(u)).toEqual({ high: 1, medium: 0, low: 0, tiny: 1 });
    const feats = withUncertainty(
      [{ properties: { geoid: "a" } }, { properties: { geoid: "zz" } }],
      new Map(u.map((x) => [x.geoid, x])),
    );
    expect(feats[0]?.properties).toMatchObject({ reliability: "high", lepAllEstimate: 1500, lepAllMoe: 200 });
    expect(feats[1]?.properties).toEqual({ geoid: "zz" });
    expect(JSON.stringify(reliabilityExpression())).toContain('"reliability"');
  });
  it("popup text escapes values and is empty without data", () => {
    expect(uncertaintyPopup({})).toBe("");
    const html = uncertaintyPopup({ reliability: "low", lepAllEstimate: 200, lepAllMoe: 180, cv: 0.547 });
    expect(html).toContain("unreliable");
    expect(html).toContain("200 ± 180");
    expect(html).toContain("CV 55%");
    expect(uncertaintyPopup({ reliability: "<script>" })).toBe("");
  });
});

describe("ACS sums", () => {
  it("uses root sum of squares, counting only the largest MOE among zero estimates", () => {
    expect(sumEstMoe([[30, 4], [40, 3]])).toEqual([70, 5]);
    expect(sumEstMoe([[30, 4], [0, 3], [0, 12]])).toEqual([30, Math.round(Math.sqrt(16 + 144) * 10) / 10]);
  });
  it("builds a record from summary-file columns", () => {
    const b01001: Record<string, number> = { B01001_E001: 1000, B01001_M001: 50, B01001_E020: 10, B01001_M020: 3, B01001_E049: 20, B01001_M049: 4 };
    const b18101: Record<string, number> = { B18101_E001: 990, B18101_M001: 50, B18101_E016: 5, B18101_M016: 3, B18101_E004: 1, B18101_M004: 4 };
    const r = recordFromColumns(b01001, b18101);
    expect(r.pop).toEqual([1000, 50]);
    expect(r.age65[0]).toBe(30);
    expect(r.cni).toEqual([990, 50]);
    expect(r.dis[0]).toBe(6);
    expect(r.dis65[0]).toBe(5);
  });
});

describe("age and disability aggregation", () => {
  const rec: AgeDisabilityRecord = { pop: [1000, 100], age65: [200, 40], cni: [980, 100], dis: [150, 30], dis65: [80, 20] };
  it("area-weights estimates and root-sum-squares MOEs", () => {
    const r = aggregateAgeDisability([hit("a", 0.5, [900, 1], [1, 1]), hit("b", 1, [900, 1], [1, 1])], { a: rec, b: rec });
    expect(r.available).toBe(true);
    if (!r.available) return;
    expect(r.unitsUsed).toBe(2);
    expect(r.unitsMissing).toBe(0);
    expect(r.coverageShare).toBe(1);
    expect(r.totals.age65.estimate).toBe(300);
    expect(r.totals.age65.moe).toBe(Math.round(Math.sqrt(20 ** 2 + 40 ** 2)));
    expect(r.totals.age65.low).toBe(r.totals.age65.estimate - r.totals.age65.moe);
  });
  it("leaves out populated units with no data and reports exactly what is covered", () => {
    const r = aggregateAgeDisability([hit("a", 1, [1500, 1], [1, 1]), hit("x", 0.5, [1000, 1], [1, 1])], { a: rec });
    expect(r.available).toBe(true);
    if (!r.available) return;
    expect(r.unitsUsed).toBe(1);
    expect(r.unitsMissing).toBe(1);
    expect(r.coverageShare).toBeCloseTo(1500 / 2000, 10);
    expect(r.totals.population.estimate).toBe(1000); // only the covered tract, never extrapolated
  });
  it("is not available when no populated unit has data", () => {
    expect(aggregateAgeDisability([hit("x", 1, [500, 1], [1, 1])], { a: rec })).toEqual({
      available: false,
      reason: AGE_DISABILITY_OUTSIDE,
    });
  });
  it("skips zero-population shapes without data", () => {
    const r = aggregateAgeDisability([hit("a", 1, [1, 1], [1, 1]), hit("water", 1, [0, 0], [0, 0])], { a: rec });
    expect(r.available && r.unitsUsed).toBe(1);
  });
  it("says why when nothing is loaded or nothing intersects", () => {
    expect(aggregateAgeDisability([hit("a", 1, [1, 1], [1, 1])], null)).toEqual({ available: false, reason: AGE_DISABILITY_NOT_LOADED });
    expect(aggregateAgeDisability([], { a: rec })).toEqual({ available: false, reason: AGE_DISABILITY_NO_UNITS });
  });
});

describe("generated data/census/age-disability-ny.json", () => {
  const file = path.join(process.cwd(), "data", "census", "age-disability-ny.json");
  it("exists, names its sources, and has New York tracts with [estimate, moe] pairs", () => {
    const d = JSON.parse(fs.readFileSync(file, "utf8")) as {
      dataVintage: string;
      sources: Record<string, string>;
      tracts: Record<string, AgeDisabilityRecord>;
    };
    expect(d.dataVintage).toBe("ACS 2020-2024 5-year");
    expect(d.sources.b01001).toMatch(/acsdt5y2024-b01001\.dat$/);
    expect(d.sources.b18101).toMatch(/acsdt5y2024-b18101\.dat$/);
    const entries = Object.entries(d.tracts);
    expect(entries.length).toBeGreaterThan(5000);
    for (const [geoid, r] of entries) {
      expect(geoid).toMatch(/^36\d{9}$/);
      expect(r.age65[0]).toBeLessThanOrEqual(r.pop[0]);
      expect(r.dis[0]).toBeLessThanOrEqual(r.cni[0]);
      expect(r.dis65[0]).toBeLessThanOrEqual(r.dis[0]);
    }
  });
});

function req(body: unknown) {
  return new NextRequest("http://localhost:3000/api/impact/depth", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  });
}
const square = (x0: number, y0: number, s: number): Geometry => ({
  type: "Polygon",
  coordinates: [[[x0, y0], [x0 + s, y0], [x0 + s, y0 + s], [x0, y0 + s], [x0, y0]]],
});

describe("POST /api/impact/depth", () => {
  it("returns per-tract reliability and age/disability totals for the demo alert", async () => {
    const res = await POST(req({ alertId: "demo-ida-nyc-2021", mode: "demo" }));
    expect(res.status).toBe(200);
    const r = ImpactDepthResponseSchema.parse(await res.json());
    // The Ida polygon touches small slivers of NJ and CT county units, so the area is "mixed".
    expect(r.level).toBe("mixed");
    expect(r.units.length).toBeGreaterThan(2000);
    expect(r.ageDisability.available).toBe(true);
    if (r.ageDisability.available) {
      expect(r.ageDisability.unitsMissing).toBe(2);
      expect(r.ageDisability.coverageShare).toBeGreaterThan(0.99);
      expect(r.ageDisability.coverageShare).toBeLessThan(1);
      expect(r.ageDisability.totals.age65.estimate).toBeGreaterThan(0);
      expect(r.ageDisability.totals.age65.moe).toBeGreaterThan(0);
      expect(r.ageDisability.totals.age65.estimate).toBeLessThan(r.ageDisability.totals.population.estimate);
    }
    expect(r.ageDisabilitySource?.dataVintage).toBe("ACS 2020-2024 5-year");
  });
  it("says not available outside New York tracts", async () => {
    const res = await POST(req({ geometry: square(-95.45, 29.68, 0.1), mode: "live" }));
    const r = ImpactDepthResponseSchema.parse(await res.json());
    expect(r.level).toBe("county");
    expect(r.ageDisability).toEqual({ available: false, reason: AGE_DISABILITY_OUTSIDE });
  });
  it("rejects a bad body and an unknown alert", async () => {
    expect((await POST(req({ mode: "demo" }))).status).toBe(400);
    expect((await POST(req({ alertId: "nope", mode: "demo" }))).status).toBe(404);
  });
});
