import { describe, expect, it } from "vitest";
import type { AlertSummary, ComposeResult } from "@/contracts";
import { filterAlerts, hazardRows, plainReason, replayCell, replayTotals, severityCounts } from "@/features/analytics/incidentModel";
import { ALL, caseViews, casesAgree, labTotals, missedErrors, outcomeCounts, selectLanguages, typeRows } from "@/features/analytics/labModel";
import { loadCases, loadMetrics } from "@/features/honesty/loadMetrics";

describe("analytics regression lab with real B-009 metrics", () => {
  it("loads the real B-009 metrics (not placeholder) and matches both per-case files", () => {
    const { metrics, problem } = loadMetrics();
    expect(problem).toBeNull();
    expect(metrics).not.toBeNull();
    expect(metrics?.placeholder).toBe(false);
    expect(metrics?.modelIds.verifier).toBe("claude:claude-sonnet-5-5");

    const langs = selectLanguages(metrics, ALL);
    expect(langs.map((l) => l.languageCode).sort()).toEqual(["bn", "vi"]);

    const vi = langs.find((l) => l.languageCode === "vi")!;
    const bn = langs.find((l) => l.languageCode === "bn")!;
    expect(vi.corrupted.overall.fullGate.k).toBe(79);
    expect(vi.corrupted.overall.fullGate.n).toBe(80);
    expect(bn.corrupted.overall.fullGate.k).toBe(37);
    expect(bn.corrupted.overall.fullGate.n).toBe(37);

    const viCases = loadCases("vi");
    const bnCases = loadCases("bn");
    expect(casesAgree(vi, viCases)).toBe(true);
    expect(casesAgree(bn, bnCases)).toBe(true);

    const totals = labTotals(langs, "fullGate")!;
    expect(totals.detected.k).toBe(116);
    expect(totals.detected.n).toBe(117);
    expect(totals.missed).toBe(1);
    expect(totals.falsePass.k).toBe(1);

    const misses = missedErrors(langs);
    expect(misses).toHaveLength(1);
    expect(misses[0]?.languageCode).toBe("vi");

    const rows = typeRows(langs);
    expect(rows.length).toBeGreaterThanOrEqual(7);

    const views = caseViews({ vi: viCases, bn: bnCases }, ["vi", "bn"], "fullGate");
    const counts = outcomeCounts(views);
    expect(counts.missed).toBe(1);
    expect(counts.detected).toBe(116);
    // Weaknesses come first in caseViews
    expect(views[0]?.outcome).toBe("missed");
  });
});

describe("analytics incident model", () => {
  it("downgrades passed_automated without a signed token to needs_human", () => {
    const unsigned = {
      status: "passed_automated",
      attempts: [],
      final: {
        checks: [],
        token: null,
        modelIds: { generator: "gemini-3.5-flash-lite", verifier: "claude:claude-sonnet-5-5" },
        checkedAt: "2026-12-13T14:40:00Z",
      },
    } as unknown as ComposeResult;
    const cell = replayCell("vi", "wea360", unsigned);
    expect(cell.status).toBe("needs_human");
    expect(cell.hasToken).toBe(false);
    expect(replayTotals([cell])).toEqual({ drafts: 1, passed: 0, needsHuman: 1, failed: 0 });
  });

  it("groups alerts by hazard and counts severities", () => {
    const alerts = [
      { event: "Flash Flood Warning", severity: "Extreme", isEmergencyTag: true, impactAvailable: "tract" },
      { event: "Flash Flood Warning", severity: "Severe", isEmergencyTag: false, impactAvailable: "county" },
      { event: "Tornado Warning", severity: "Extreme", isEmergencyTag: false, impactAvailable: "none" },
    ] as unknown as AlertSummary[];
    expect(filterAlerts(alerts, "Extreme")).toHaveLength(2);
    expect(severityCounts(alerts)).toEqual({ all: 3, Extreme: 2, Severe: 1, Moderate: 0, Minor: 0 });
    const rows = hazardRows(alerts);
    expect(rows[0]).toEqual({ event: "Flash Flood Warning", count: 2, emergencies: 1, withImpact: 2 });
  });

  it("replaces internal enum keys with readable words", () => {
    expect(plainReason("dropped do_not_travel_or_drive and higher_lower")).toBe("dropped 'do not travel or drive' and higher ground");
  });
});
