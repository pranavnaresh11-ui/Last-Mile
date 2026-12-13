import { describe, expect, it } from "vitest";
import { languageFlag, percent, provisionalSupport, resolveMode, splitMethodLabel, tableUsedLabel } from "@/features/alert/labels";
import { geometryBounds, legendItems, shareBucket, stepExpression, LEP_SHARE_COLORS } from "@/features/map/shading";

describe("alert page labels", () => {
  it("names the PUMA split in plain words (contract v2)", () => {
    expect(tableUsedLabel("C16001+B16001_puma_split")).toBe(
      "Detailed languages split from broad Census groups using PUMA-level shares (an approximation).",
    );
    expect(splitMethodLabel("puma_share_split")).toBe("split by PUMA shares");
    expect(splitMethodLabel("direct")).toBeNull();
  });
  it("never rounds a share up", () => {
    expect(percent(0.3677369520643329)).toBe("36.7%");
    expect(percent(0.36799)).toBe("36.7%");
    expect(percent(null)).toBeNull();
    expect(percent(Number.NaN)).toBeNull();
  });
  it("flags languages by phone alerts, FCC template, or neither", () => {
    expect(languageFlag({ coveredByCurrentPhoneAlerts: true, fccTemplateLanguage: true })).toBe("phone_alerts");
    expect(languageFlag({ coveredByCurrentPhoneAlerts: false, fccTemplateLanguage: true })).toBe("fcc_template");
    expect(languageFlag({ coveredByCurrentPhoneAlerts: false, fccTemplateLanguage: false })).toBe("no_template");
  });
  it("never claims a language is tested before the test lab runs", () => {
    for (const s of [true, false]) expect(provisionalSupport(s).label.toLowerCase()).not.toMatch(/\btested\b|passed|verified/);
  });
  it("forces demo mode for demo ids", () => {
    expect(resolveMode("demo-ida-nyc-2021", undefined)).toBe("demo");
    expect(resolveMode("urn:oid:2.49.0.1.840.0.x", "demo")).toBe("demo");
    expect(resolveMode("urn:oid:2.49.0.1.840.0.x", undefined)).toBe("live");
  });
});

describe("map shading", () => {
  it("buckets shares on the legend breaks", () => {
    expect(shareBucket(0)).toBe(0);
    expect(shareBucket(0.05)).toBe(1);
    expect(shareBucket(0.2158)).toBe(3);
    expect(shareBucket(0.9)).toBe(4);
    expect(legendItems()).toHaveLength(LEP_SHARE_COLORS.length);
    expect(legendItems()[0]?.label).toBe("under 5%");
    expect(legendItems()[4]?.label).toBe("30% or more");
    expect(stepExpression()).toHaveLength(3 + 2 * 4);
  });
  it("computes polygon bounds", () => {
    expect(geometryBounds({ type: "Polygon", coordinates: [[[-74, 40], [-73, 41], [-73.5, 40.5], [-74, 40]]] })).toEqual([[-74, 40], [-73, 41]]);
    expect(geometryBounds({ type: "Polygon", coordinates: [] })).toBeNull();
  });
});

describe("map worker asset", () => {
  it("public/ worker is byte-identical to the installed maplibre-gl version", async () => {
    const { readFileSync } = await import("node:fs");
    const served = readFileSync("public/maplibre/maplibre-gl-worker.mjs");
    const installed = readFileSync("node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs");
    expect(served.equals(installed)).toBe(true);
  });
});
