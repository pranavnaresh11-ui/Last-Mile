import { afterEach, describe, expect, it } from "vitest";
import { ApiClientError, api, setFetchForTests } from "@/lib/client/api";
import { estimateLabel } from "@/components/common/EstimateText";
import alertsFixture from "@/contracts/fixtures/alerts.json";
import alertDetailFixture from "@/contracts/fixtures/alert-detail.json";
import impactFixture from "@/contracts/fixtures/impact.json";
import impactUnitsFixture from "@/contracts/fixtures/impact-units.json";
import languagesFixture from "@/contracts/fixtures/languages.json";
import composePassFixture from "@/contracts/fixtures/compose-pass.json";
import verifyFailFixture from "@/contracts/fixtures/verify-fail.json";
import exportOkFixture from "@/contracts/fixtures/export-ok.json";
import healthFixture from "@/contracts/fixtures/health.json";

interface Call {
  url: string;
  init?: RequestInit;
}

function respondWith(body: unknown, status = 200): Call[] {
  const calls: Call[] = [];
  setFetchForTests(async (url, init) => {
    calls.push({ url, init });
    return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  });
  return calls;
}

afterEach(() => setFetchForTests(null));

describe("API client parses every contract fixture", () => {
  it("alerts", async () => {
    const calls = respondWith(alertsFixture);
    const res = await api.alerts("demo");
    expect(res.alerts).toHaveLength(3);
    expect(calls[0]?.url).toBe("/api/alerts?mode=demo");
  });

  it("alert detail", async () => {
    const calls = respondWith(alertDetailFixture);
    const res = await api.alert("demo-ida-nyc-2021", "demo");
    expect(res.alert.id).toBe("demo-ida-nyc-2021");
    expect(calls[0]?.url).toBe("/api/alerts/demo-ida-nyc-2021?mode=demo");
  });

  it("alert status with simulation", async () => {
    const calls = respondWith({
      alertId: "demo-ida-nyc-2021",
      status: "simulated_cancelled",
      checkedAt: "2026-12-13T00:00:00Z",
      reason: "SIMULATED",
      replacedBy: null,
    });
    const res = await api.alertStatus("demo-ida-nyc-2021", "cancelled");
    expect(res.status).toBe("simulated_cancelled");
    expect(calls[0]?.url).toBe("/api/alert-status/demo-ida-nyc-2021?simulate=cancelled");
  });

  it("impact and impact units are POSTed with a JSON body", async () => {
    const calls = respondWith(impactFixture);
    const impact = await api.impact({ alertId: "demo-ida-nyc-2021", mode: "demo" });
    expect(impact.languages.length).toBeGreaterThanOrEqual(6);
    expect(calls[0]?.init?.method).toBe("POST");
    expect(JSON.parse(String(calls[0]?.init?.body))).toEqual({ alertId: "demo-ida-nyc-2021", mode: "demo" });

    respondWith(impactUnitsFixture);
    const units = await api.impactUnits({ alertId: "demo-ida-nyc-2021", mode: "demo" });
    expect(units.units.features).toHaveLength(3);
  });

  it("languages, compose, verify, export, health", async () => {
    respondWith(languagesFixture);
    expect((await api.languages()).languages).toHaveLength(2);

    respondWith(composePassFixture);
    const compose = await api.compose({
      alertId: "demo-ida-nyc-2021",
      mode: "demo",
      languageCode: "bn",
      format: "wea360",
      translator: "llm",
    });
    expect(compose.status).toBe("passed_automated");

    respondWith(verifyFailFixture);
    const verify = await api.verify({
      alertId: "demo-ida-nyc-2021",
      sourceText: null,
      mode: "demo",
      languageCode: "bn",
      format: "wea360",
      candidateText: "x",
    });
    expect(verify.status).toBe("failed");

    respondWith(exportOkFixture);
    const exp = await api.export({
      candidateText: "x",
      token: "t",
      channel: "wea360",
      reviewer: { decision: "approved", note: "" },
    });
    expect(exp.ok).toBe(true);

    respondWith(healthFixture);
    expect((await api.health()).stubs).toBe(true);
  });
});

describe("API client errors", () => {
  it("throws schema_mismatch when a response does not match its contract", async () => {
    respondWith({ contractVersion: 1, alerts: "not an array" });
    await expect(api.alerts("demo")).rejects.toMatchObject({ name: "ApiClientError", code: "schema_mismatch" });
  });

  it("maps an ApiError body with HTTP 429 to rate_limited", async () => {
    respondWith({ error: { code: "rate_limited", message: "Slow down." } }, 429);
    const err = await api.verify({
      alertId: "a",
      sourceText: null,
      mode: "demo",
      languageCode: "bn",
      format: "wea360",
      candidateText: "x",
    }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiClientError);
    expect((err as ApiClientError).code).toBe("rate_limited");
    expect((err as ApiClientError).status).toBe(429);
    expect((err as ApiClientError).message).toBe("Slow down.");
  });

  it("throws network when fetch itself fails", async () => {
    setFetchForTests(async () => {
      throw new TypeError("fetch failed");
    });
    await expect(api.health()).rejects.toMatchObject({ code: "network" });
  });
});

describe("estimateLabel", () => {
  it("shows only a range for counts under 100", () => {
    expect(estimateLabel({ estimate: 42, moe: 30, low: 12, high: 72 })).toBe("between 12 and 72");
  });

  it("shows the estimate and range for larger counts, rounded", () => {
    expect(estimateLabel({ estimate: 73098.4, moe: 4000, low: 69098.4, high: 77098.4 })).toBe(
      "≈ 73,098 (range 69,098 to 77,098)",
    );
  });
});
