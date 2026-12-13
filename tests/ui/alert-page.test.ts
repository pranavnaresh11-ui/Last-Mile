import { describe, expect, it } from "vitest";
import { householdsView, languageFlag, percent, resolveMode, splitMethodLabel, tableUsedLabel } from "@/features/alert/labels";
import { badgeTooltip, supportBadge } from "@/core/metrics";
import { badgeFor } from "@/features/support/SupportBadgeText";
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
    // Without a real harness run, no language can reach "tested", and the tooltip says it was not measured.
    for (const gloss of [0, 5, 30]) {
      const b = supportBadge({ negationMarkers: { count: 3, sourced: 3 }, glossary: { total: gloss, sourced: gloss, needsReview: 0 } }, null);
      expect(b.level).not.toBe("tested");
      expect(b.measured).toBe(false);
      expect(badgeTooltip(b)).toMatch(/^Not yet measured/);
    }
    // Languages with no config are untested.
    expect(badgeFor({}, "zh").level).toBe("untested");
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

describe("limited-English households (A-015)", () => {
  const note = "Households where no one 14 or older speaks English 'very well' (Census term: limited English speaking household). Language groups are broad in this table.";
  it("shows one total with its range and the server's note verbatim", () => {
    const v = householdsView({
      households: {
        limitedEnglishHouseholds: { estimate: 473330, moe: 6959, low: 466371, high: 480289 },
        totalHouseholds: { estimate: 3399651, moe: 11675, low: 3387976, high: 3411326 },
        table: "B16002",
        note,
      },
      warnings: [],
    });
    expect(v).toEqual({ kind: "total", limited: "≈ 473,330 (range 466,371 to 480,289)", total: "≈ 3,399,651 (range 3,387,976 to 3,411,326)", note });
  });
  it("when null, says not available and carries the server's warning", () => {
    const warning = "Household figures (ACS B16002) are not available for every Census unit in this area, so no household total is shown.";
    expect(householdsView({ households: null, warnings: ["Small counts under 100 are shown as ranges.", warning] })).toEqual({ kind: "unavailable", warning });
    expect(householdsView({ households: null, warnings: [] })).toEqual({ kind: "unavailable", warning: null });
  });
});
