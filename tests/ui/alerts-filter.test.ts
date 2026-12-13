import { describe, expect, it } from "vitest";
import { AlertsResponseSchema, type AlertSummary } from "@/contracts";
import alertsFixture from "@/contracts/fixtures/alerts.json";
import {
  DEFAULT_FILTERS,
  DEMO_ALERT_ID,
  absoluteTime,
  filterAlerts,
  relativeTime,
  severityRank,
} from "@/features/alerts/filter";

const alerts = AlertsResponseSchema.parse(alertsFixture).alerts;
const ids = (xs: AlertSummary[]) => xs.map((a) => a.id);

describe("alerts list filters (B-002)", () => {
  it("excludes the pinned demo alert from the list", () => {
    expect(ids(filterAlerts(alerts, { ...DEFAULT_FILTERS, weaOnly: false }))).not.toContain(DEMO_ALERT_ID);
  });

  it("phone-alert types only is on by default and hides non-WEA types", () => {
    expect(DEFAULT_FILTERS.weaOnly).toBe(true);
    const out = filterAlerts(alerts, DEFAULT_FILTERS);
    expect(out.every((a) => a.alertTypeKey !== null)).toBe(true);
    expect(ids(out)).not.toContain("demo-flood-advisory-stub");
    expect(ids(filterAlerts(alerts, { ...DEFAULT_FILTERS, weaOnly: false }))).toContain("demo-flood-advisory-stub");
  });

  it("severity filter keeps that severity or worse", () => {
    const out = filterAlerts(alerts, { weaOnly: false, minSeverity: "Severe", hasImpact: false });
    expect(out.every((a) => severityRank(a.severity) <= severityRank("Severe"))).toBe(true);
    expect(ids(out)).not.toContain("demo-flood-advisory-stub");
  });

  it("has-impact filter drops alerts without an estimate", () => {
    const out = filterAlerts(alerts, { weaOnly: false, minSeverity: "any", hasImpact: true });
    expect(out.every((a) => a.impactAvailable !== "none")).toBe(true);
  });

  it("unknown severities rank as Unknown", () => {
    expect(severityRank("Whatever")).toBe(severityRank("Unknown"));
  });

  it("formats relative and absolute times", () => {
    const now = new Date("2026-12-13T05:00:00Z");
    expect(relativeTime("2026-12-13T07:05:00Z", now)).toBe("in 2 h 5 min");
    expect(relativeTime("2026-12-13T04:30:00Z", now)).toBe("30 min ago");
    expect(relativeTime(null, now)).toBeNull();
    expect(absoluteTime("2021-09-02T01:28:00Z")).toMatch(/Sep 1, 2021, 9:28\s?PM EDT/);
  });
});
