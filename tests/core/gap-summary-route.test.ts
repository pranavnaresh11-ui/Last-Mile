import { beforeEach, describe, expect, it, vi } from "vitest";
import { GapSummarySchema, type AlertDetail, type AlertSummary, type AlertsResponse } from "@/contracts";
import alertsFixture from "@/contracts/fixtures/alerts.json";
import { UpstreamError } from "@/core/nws/client";

const nws = vi.hoisted(() => ({
  getAlerts: vi.fn<(mode: "live" | "demo") => Promise<AlertsResponse>>(),
  getAlertDetail: vi.fn<(id: string, mode: string) => Promise<AlertDetail | null>>(),
}));
vi.mock("@/core/nws", () => nws);

const { GET } = await import("@/app/api/gap-summary/route");
const { gapCandidates, resetGapSummaryCache } = await import("@/core/geo/liveGap");

const TEMPLATE = alertsFixture.alerts[0] as AlertSummary;
const HOUSTON = {
  type: "Polygon" as const,
  coordinates: [[[-95.45, 29.68], [-95.35, 29.68], [-95.35, 29.78], [-95.45, 29.78], [-95.45, 29.68]]],
};

function summary(id: string, over: Partial<AlertSummary> = {}): AlertSummary {
  return { ...TEMPLATE, id, dataMode: "live", impactAvailable: "county", ...over };
}

function feed(alerts: AlertSummary[], over: Partial<AlertsResponse> = {}): AlertsResponse {
  return { contractVersion: 1, dataMode: "live", fetchedAt: "2026-12-13T12:00:00Z", stale: false, alerts, warnings: [], ...over };
}

beforeEach(() => {
  resetGapSummaryCache();
  nws.getAlerts.mockReset();
  nws.getAlertDetail.mockReset();
});

describe("gapCandidates", () => {
  it("keeps only active WEA-type alerts with an area", () => {
    const kept = gapCandidates([
      summary("wea"),
      summary("no-template", { alertTypeKey: null }),
      summary("no-area", { geometrySource: "none" }),
      summary("cancel", { messageType: "Cancel" }),
      summary("zones", { geometrySource: "zones" }),
    ]);
    expect(kept.map((a) => a.id)).toEqual(["wea", "zones"]);
  });
});

describe("GET /api/gap-summary", () => {
  it("returns schema-valid JSON at county level for a mocked Texas alert", async () => {
    nws.getAlerts.mockResolvedValue(feed([summary("tx-1"), summary("not-wea", { alertTypeKey: null })]));
    nws.getAlertDetail.mockImplementation(async (id) => ({ geometry: id === "tx-1" ? HOUSTON : null }) as AlertDetail);

    const res = await GET();
    expect(res.status).toBe(200);
    const body = GapSummarySchema.parse(await res.json());
    expect(body.level).toBe("county");
    expect(body.activeAlertsConsidered).toBe(1);
    expect(body.alertsWithImpact).toBe(1);
    expect(body.lepOtherThanSpanish.estimate).toBeGreaterThan(0);
    expect(body.lepOtherThanSpanish.moe).toBeGreaterThan(0);
    expect(nws.getAlertDetail).toHaveBeenCalledTimes(1);
    expect(nws.getAlertDetail).toHaveBeenCalledWith("tx-1", "live");
  });

  it("caches the result for 10 minutes", async () => {
    nws.getAlerts.mockResolvedValue(feed([]));
    await GET();
    await GET();
    expect(nws.getAlerts).toHaveBeenCalledTimes(1);
  });

  it("returns level none with zeros when there are no active WEA-type alerts", async () => {
    nws.getAlerts.mockResolvedValue(feed([]));
    const body = GapSummarySchema.parse(await (await GET()).json());
    expect(body.level).toBe("none");
    expect(body.lepNoFccTemplate.estimate).toBe(0);
  });

  it("skips an alert whose detail cannot be loaded and says so", async () => {
    nws.getAlerts.mockResolvedValue(feed([summary("tx-1"), summary("tx-2")]));
    nws.getAlertDetail.mockImplementation(async (id) => {
      if (id === "tx-2") throw new UpstreamError("down");
      return { geometry: HOUSTON } as AlertDetail;
    });
    const body = GapSummarySchema.parse(await (await GET()).json());
    expect(body.activeAlertsConsidered).toBe(2);
    expect(body.alertsWithImpact).toBe(1);
    expect(body.note).toContain("1 alert area(s) could not be loaded");
  });

  it("returns 503 upstream_unavailable when the NWS feed is offline", async () => {
    nws.getAlerts.mockResolvedValue(feed([], { dataMode: "offline" }));
    const res = await GET();
    expect(res.status).toBe(503);
    expect((await res.json()).error.code).toBe("upstream_unavailable");
  });

  it("returns 503 upstream_unavailable when getAlerts throws UpstreamError", async () => {
    nws.getAlerts.mockRejectedValue(new UpstreamError("NWS unreachable"));
    const res = await GET();
    expect(res.status).toBe(503);
    expect((await res.json()).error.code).toBe("upstream_unavailable");
  });
});
