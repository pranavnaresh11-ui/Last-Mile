// A-011 UpdateLock (BUILD_SPEC 13.2): every currency status, with a mocked fetch behind Lane B's real NWS client.
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { AlertCurrencySchema, COPY } from "@/contracts";
import {
  CURRENCY_REASONS,
  activeReferencesFetcher,
  alertSnapshotFetcher,
  checkCurrency,
  findReplacement,
  isExpired,
  parseSimulate,
  type CurrencyDeps,
} from "@/core/currency";
import { ACTIVE_URL, NWS_BASE, createNwsClient } from "@/core/nws/client";
import { GET as getAlertStatus } from "@/app/api/alert-status/[id]/route";

const NOW = new Date("2026-12-13T07:00:00Z");
const ID = "urn:oid:2.49.0.1.840.0.aaaa.001.1";
const NEWER = "urn:oid:2.49.0.1.840.0.bbbb.002.1";
const UA = "(LastMile test, contact pending)";

function feature(id: string, props: Record<string, unknown> = {}) {
  return {
    id: `${NWS_BASE}/alerts/${id}`,
    type: "Feature",
    geometry: { type: "Polygon", coordinates: [[[-74, 40.7], [-73.9, 40.7], [-73.9, 40.8], [-74, 40.7]]] },
    properties: {
      "@id": `${NWS_BASE}/alerts/${id}`,
      id,
      event: "Flash Flood Warning",
      headline: "Flash Flood Warning issued for Queens County",
      instruction: "Move to higher ground now.",
      severity: "Severe",
      urgency: "Immediate",
      certainty: "Observed",
      areaDesc: "Queens, NY",
      senderName: "NWS New York NY",
      messageType: "Alert",
      sent: "2026-12-13T06:00:00-05:00",
      effective: "2026-12-13T06:00:00-05:00",
      expires: "2026-12-13T09:00:00-05:00", // 14:00Z, after NOW
      references: [],
      ...props,
    },
  };
}

type Route = { status: number; body?: unknown } | "throw";

/** A mocked fetch that answers /alerts/{id} and /alerts/active, and records the User-Agent it was sent. */
function mockFetch(routes: { detail: Route; active: Route }) {
  const seen: { url: string; ua: string | null }[] = [];
  const fetchFn = async (url: string, init: RequestInit) => {
    seen.push({ url, ua: new Headers(init.headers).get("User-Agent") });
    const r = url === ACTIVE_URL ? routes.active : url.startsWith(`${NWS_BASE}/alerts/`) ? routes.detail : { status: 404 };
    if (r === "throw") throw new TypeError("fetch failed");
    return new Response(JSON.stringify(r.body ?? {}), { status: r.status, headers: { "content-type": "application/geo+json" } });
  };
  return { fetchFn, seen };
}

function depsFor(routes: { detail: Route; active: Route }): { deps: CurrencyDeps; seen: { url: string; ua: string | null }[] } {
  const { fetchFn, seen } = mockFetch(routes);
  const client = createNwsClient({
    fetch: fetchFn,
    now: () => NOW.getTime(),
    sleep: async () => {},
    userAgent: UA,
    readDemoAlert: () => null,
    readCensusMeta: () => null,
  });
  return {
    deps: {
      getAlert: alertSnapshotFetcher((id) => client.getAlertDetail(id, "live")),
      getActiveReferences: activeReferencesFetcher(fetchFn, UA),
      now: () => NOW,
    },
    seen,
  };
}

const activeWith = (...features: ReturnType<typeof feature>[]) => ({ status: 200, body: { type: "FeatureCollection", features } });

describe("UpdateLock: live alerts (mocked fetch)", () => {
  it("current: alert is live, not replaced, not expired; both NWS calls carry the User-Agent", async () => {
    const { deps, seen } = depsFor({ detail: { status: 200, body: feature(ID) }, active: activeWith(feature(ID)) });
    const c = await checkCurrency(ID, "none", deps);
    expect(c).toEqual({ alertId: ID, status: "current", checkedAt: NOW.toISOString(), reason: CURRENCY_REASONS.current, replacedBy: null });
    AlertCurrencySchema.parse(c);
    expect(seen.map((s) => s.url)).toEqual([`${NWS_BASE}/alerts/${encodeURIComponent(ID)}`, ACTIVE_URL]);
    expect(seen.every((s) => s.ua === UA)).toBe(true);
  });

  it("cancelled: messageType Cancel", async () => {
    const { deps } = depsFor({ detail: { status: 200, body: feature(ID, { messageType: "Cancel" }) }, active: activeWith() });
    const c = await checkCurrency(ID, "none", deps);
    expect(c.status).toBe("cancelled");
    expect(c.reason).toBe(CURRENCY_REASONS.cancelled);
  });

  it("updated: replacedBy present on the alert (full URL kept as-is)", async () => {
    const url = `${NWS_BASE}/alerts/${NEWER}`;
    const { deps } = depsFor({ detail: { status: 200, body: feature(ID, { replacedBy: url, replacedAt: "2026-12-13T06:30:00-05:00" }) }, active: activeWith() });
    const c = await checkCurrency(ID, "none", deps);
    expect(c.status).toBe("updated");
    expect(c.replacedBy).toBe(url);
    expect(c.reason).toBe(CURRENCY_REASONS.updated);
  });

  it("updated: a newer alert in /alerts/active lists this id in its references", async () => {
    const newer = feature(NEWER, {
      messageType: "Update",
      references: [{ "@id": `${NWS_BASE}/alerts/${ID}`, identifier: ID, sender: "w-nws.webmaster@noaa.gov", sent: "2026-12-13T06:00:00-05:00" }],
    });
    const { deps } = depsFor({ detail: { status: 200, body: feature(ID) }, active: activeWith(feature(ID), newer) });
    const c = await checkCurrency(ID, "none", deps);
    expect(c.status).toBe("updated");
    expect(c.replacedBy).toBe(NEWER);
  });

  it("expired: expires in the past", async () => {
    const { deps } = depsFor({ detail: { status: 200, body: feature(ID, { expires: "2026-12-13T01:00:00-05:00" }) }, active: activeWith() });
    const c = await checkCurrency(ID, "none", deps);
    expect(c.status).toBe("expired");
    expect(c.reason).toBe(CURRENCY_REASONS.expired);
  });

  it("unknown: fetch throws (network down / timeout)", async () => {
    const { deps } = depsFor({ detail: "throw", active: "throw" });
    const c = await checkCurrency(ID, "none", deps);
    expect(c.status).toBe("unknown");
    expect(c.reason).toBe("Could not confirm this alert is still current.");
  });

  it("unknown: NWS answers 500", async () => {
    const { deps } = depsFor({ detail: { status: 500 }, active: { status: 500 } });
    expect((await checkCurrency(ID, "none", deps)).status).toBe("unknown");
  });

  it("unknown: NWS answers 404 for the alert", async () => {
    const { deps } = depsFor({ detail: { status: 404 }, active: activeWith() });
    expect((await checkCurrency(ID, "none", deps)).status).toBe("unknown");
  });

  it("unknown: the alert loads but /alerts/active fails, so an update cannot be ruled out", async () => {
    const { deps } = depsFor({ detail: { status: 200, body: feature(ID) }, active: "throw" });
    expect((await checkCurrency(ID, "none", deps)).status).toBe("unknown");
  });

  it("order: Cancel wins over replacedBy and expiry; replacedBy wins over expiry", async () => {
    const all = { messageType: "Cancel", replacedBy: `${NWS_BASE}/alerts/${NEWER}`, expires: "2020-01-01T00:00:00Z" };
    expect((await checkCurrency(ID, "none", depsFor({ detail: { status: 200, body: feature(ID, all) }, active: activeWith() }).deps)).status).toBe("cancelled");
    const rep = { replacedBy: `${NWS_BASE}/alerts/${NEWER}`, expires: "2020-01-01T00:00:00Z" };
    expect((await checkCurrency(ID, "none", depsFor({ detail: { status: 200, body: feature(ID, rep) }, active: activeWith() }).deps)).status).toBe("updated");
  });

  it("simulate is ignored for live ids", async () => {
    const { deps } = depsFor({ detail: { status: 200, body: feature(ID) }, active: activeWith() });
    expect((await checkCurrency(ID, "cancelled", deps)).status).toBe("current");
  });
});

describe("UpdateLock: demo alerts", () => {
  const never: CurrencyDeps = {
    getAlert: () => Promise.reject(new Error("demo must not call NWS")),
    getActiveReferences: () => Promise.reject(new Error("demo must not call NWS")),
    now: () => NOW,
  };

  it("demo: historical replay reason", async () => {
    const c = await checkCurrency("demo-ida-nyc-2021", "none", never);
    expect(c).toEqual({
      alertId: "demo-ida-nyc-2021",
      status: "demo",
      checkedAt: NOW.toISOString(),
      reason: "Historical replay. There is no live NWS message to compare.",
      replacedBy: null,
    });
  });

  it("simulated_cancelled and simulated_updated carry COPY.simulatedLabel", async () => {
    const cancelled = await checkCurrency("demo-ida-nyc-2021", "cancelled", never);
    expect(cancelled.status).toBe("simulated_cancelled");
    expect(cancelled.reason).toBe(COPY.simulatedLabel);
    const updated = await checkCurrency("demo-ida-nyc-2021", "updated", never);
    expect(updated.status).toBe("simulated_updated");
    expect(updated.reason).toBe(COPY.simulatedLabel);
  });
});

describe("UpdateLock helpers", () => {
  it("parseSimulate accepts only cancelled / updated", () => {
    expect(parseSimulate("cancelled")).toBe("cancelled");
    expect(parseSimulate("updated")).toBe("updated");
    expect(parseSimulate("none")).toBe("none");
    expect(parseSimulate("garbage")).toBe("none");
    expect(parseSimulate(null)).toBe("none");
  });

  it("findReplacement matches identifiers and @id URLs, never the alert itself", () => {
    expect(findReplacement(ID, [{ id: ID, references: [ID] }])).toBeNull();
    expect(findReplacement(ID, [{ id: NEWER, references: [`${NWS_BASE}/alerts/${ID}`] }])).toBe(NEWER);
    expect(findReplacement(ID, [{ id: NEWER, references: ["urn:oid:other"] }])).toBeNull();
  });

  it("isExpired: null or unparseable expiry is not expired", () => {
    expect(isExpired(null, NOW)).toBe(false);
    expect(isExpired("not a date", NOW)).toBe(false);
    expect(isExpired("2026-12-13T06:59:59Z", NOW)).toBe(true);
    expect(isExpired("2026-12-13T07:00:01Z", NOW)).toBe(false);
  });
});

describe("GET /api/alert-status/[id]", () => {
  const get = (id: string, q = "") =>
    getAlertStatus(new NextRequest(`http://localhost:3000/api/alert-status/${id}${q}`), { params: Promise.resolve({ id }) });

  it("demo id: demo, simulated_cancelled, simulated_updated (no NWS call)", async () => {
    expect(AlertCurrencySchema.parse(await (await get("demo-ida-nyc-2021")).json()).status).toBe("demo");
    const c = AlertCurrencySchema.parse(await (await get("demo-ida-nyc-2021", "?simulate=cancelled")).json());
    expect(c.status).toBe("simulated_cancelled");
    expect(c.reason).toBe(COPY.simulatedLabel);
    expect(AlertCurrencySchema.parse(await (await get("demo-ida-nyc-2021", "?simulate=updated")).json()).status).toBe("simulated_updated");
  });
});
