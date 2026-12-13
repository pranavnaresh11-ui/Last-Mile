import { describe, expect, it } from "vitest";
import type { ComposeResult, FeatureCollection, ImpactResult } from "@/contracts";
import {
  failedReasons,
  filterLanguageRows,
  isCountyGeoid,
  languageRows,
  relativeMoeLabel,
  sharePercent,
  splitUnits,
  summarizeStatus,
  unitProps,
  verdictFrom,
} from "@/features/intelmap/logic";

describe("intelligence map verdict and status honesty", () => {
  it("never shows passed_automated without a signed token as passed", () => {
    const unsigned = {
      status: "passed_automated",
      final: { token: null, checkedAt: "2026-12-13T15:00:00Z", checks: [] },
    } as unknown as ComposeResult;
    expect(verdictFrom(unsigned).kind).toBe("unavailable");

    const signed = {
      status: "passed_automated",
      final: { token: "sig", checkedAt: "2026-12-13T15:00:00Z", checks: [] },
    } as unknown as ComposeResult;
    expect(verdictFrom(signed).kind).toBe("passed");
  });

  it("summarizes multi-format verdicts and extracts failed check labels", () => {
    const blocked = {
      kind: "results" as const,
      verdicts: [
        { format: "wea360" as const, label: "Phone alert 360", verdict: { kind: "failed" as const, failed: ["Protective action kept"] } },
        { format: "radio" as const, label: "Radio", verdict: { kind: "failed" as const, failed: ["Protective action kept", "Numbers match"] } },
      ],
    };
    expect(summarizeStatus(blocked).status).toBe("fail");
    expect(failedReasons(blocked)).toEqual(["Protective action kept", "Numbers match"]);

    const mixed = {
      kind: "results" as const,
      verdicts: [
        { format: "wea360" as const, label: "Phone alert 360", verdict: { kind: "passed" as const, checkedAt: "2026-12-13T15:00:00Z" } },
        { format: "wea90" as const, label: "Phone alert 90", verdict: { kind: "needs_human" as const } },
      ],
    };
    expect(summarizeStatus(mixed).status).toBe("pass");
    expect(summarizeStatus(mixed).text).toContain("Passed automated checks");
  });
});

describe("intelligence map language priority and Census units", () => {
  it("ranks non-phone-alert languages by estimated population and never rounds shares up or MOE down", () => {
    const impact = {
      totals: { lepAll: { estimate: 100000, moe: 1000, low: 99000, high: 101000 } },
      languages: [
        {
          code: "es",
          name: "Spanish",
          isGroup: false,
          coveredByCurrentPhoneAlerts: true,
          fccTemplateLanguage: true,
          supportedByLastMile: true,
          splitMethod: "direct",
          estimate: { estimate: 50000, moe: 1000, low: 49000, high: 51000 },
        },
        {
          code: "bn",
          name: "Bengali",
          isGroup: false,
          coveredByCurrentPhoneAlerts: false,
          fccTemplateLanguage: false,
          supportedByLastMile: true,
          splitMethod: "puma_share",
          estimate: { estimate: 12000, moe: 1200, low: 10800, high: 13200 },
        },
      ],
    } as unknown as ImpactResult;

    const rows = languageRows(impact);
    expect(rows.find((r) => r.code === "es")?.priority).toBeNull();
    expect(rows.find((r) => r.code === "bn")?.priority).toBe(1);
    expect(filterLanguageRows(rows, "no_template").map((r) => r.code)).toEqual(["bn"]);
    expect(sharePercent(0.1299)).toBe("12.9%");
    expect(sharePercent(0.0004)).toBe("under 0.1%");
    expect(relativeMoeLabel(0.101)).toBe("±11%");
  });

  it("separates 11-digit tracts from 5-digit county fallback units", () => {
    expect(isCountyGeoid("34003")).toBe(true);
    expect(isCountyGeoid("36081000100")).toBe(false);
    const fc = {
      type: "FeatureCollection",
      features: [
        { type: "Feature", properties: { geoid: "36081000100", name: "Queens Tract 1", fraction: 0.9, lepShare: 0.3, lepOtherThanSpanish: 450 }, geometry: null },
        { type: "Feature", properties: { geoid: "34003", name: "Bergen County", fraction: 0.4, lepShare: 0.12, lepOtherThanSpanish: 9000 }, geometry: null },
      ],
    } as unknown as FeatureCollection;
    const { tracts, counties } = splitUnits(fc);
    expect(tracts.features).toHaveLength(1);
    expect(counties.features).toHaveLength(1);
    expect(unitProps(counties.features[0]!).isCounty).toBe(true);
  });
});
