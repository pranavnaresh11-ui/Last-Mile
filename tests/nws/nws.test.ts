import { describe, expect, it } from "vitest";
import { AlertDetailSchema, AlertSummarySchema, AlertsResponseSchema } from "@/contracts";
import { alertTypeKeyFor, FCC_ALERT_TYPE_KEYS } from "@/core/nws/alertTypes";
import { createNwsClient, unionGeometries, CACHE_MS, STALE_AFTER_MS, type NwsDeps } from "@/core/nws/client";
import {
  chooseComposeSource,
  impactAvailableFor,
  parseDetail,
  parseSummary,
  referenceIds,
  sortAlerts,
  stateFipsFromSame,
  type NwsFeature,
} from "@/core/nws/parse";
import demoAlert from "../../data/demo/alert.json";
import censusMeta from "../../data/census/meta.json";
import fccTemplates from "../../data/fcc/templates.json";
import sample from "../../scripts/nws/sample-active.json";
import extra from "../../scripts/nws/sample-extra.json";

const features = sample.features as unknown as NwsFeature[];
const meta = { states: censusMeta.states, countyFallback: false }; // pinned: Lane A flips meta.json countyFallback in A-014; the true case is tested explicitly below
const zones = extra.zones as unknown as Record<string, { geometry: unknown }>;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/geo+json" } });
}

function makeDeps(over: Partial<NwsDeps> = {}): NwsDeps & { calls: string[]; clock: { t: number } } {
  const clock = { t: Date.parse("2026-12-13T06:00:00Z") };
  const calls: string[] = [];
  return {
    calls,
    clock,
    fetch: async (url) => {
      calls.push(url);
      return json(sample);
    },
    now: () => clock.t,
    sleep: async () => {},
    userAgent: "(LastMile hackathon, contact pending)",
    readDemoAlert: () => demoAlert,
    readCensusMeta: () => meta,
    ...over,
  };
}

describe("NWS parsing on real saved responses (B-003)", () => {
  it("every saved feature parses into a valid summary and detail", () => {
    for (const f of features) {
      expect(AlertSummarySchema.safeParse(parseSummary(f, { dataMode: "live", censusMeta: meta })).success).toBe(true);
      const d = parseDetail(f, { dataMode: "live", censusMeta: meta });
      expect(AlertDetailSchema.safeParse(d).success).toBe(true);
      expect(d.sourceText.composeSource.length).toBeGreaterThan(0);
      expect(d.id).toMatch(/^urn:oid:/);
      expect(d.sourceUrl).toMatch(/^https:\/\/api\.weather\.gov\/alerts\//);
    }
  });

  it("maps references objects to identifier strings", () => {
    const withRefs = features.find((f) => Array.isArray(f.properties.references) && (f.properties.references as unknown[]).length > 0);
    expect(withRefs).toBeDefined();
    const ids = referenceIds(withRefs!.properties);
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) expect(id).toMatch(/^urn:oid:/);
  });

  it("reads replacedBy (full URL, history feed) and absent replacedBy as null", () => {
    const replaced = parseDetail(extra.replaced as unknown as NwsFeature, { dataMode: "live", censusMeta: meta });
    expect(replaced.replacedBy).toMatch(/^https:\/\/api\.weather\.gov\/alerts\/urn:oid:/);
    const active = parseDetail(features[0]!, { dataMode: "live", censusMeta: meta });
    expect(active.replacedBy).toBeNull();
    const cancel = parseSummary(extra.cancel as unknown as NwsFeature, { dataMode: "live", censusMeta: meta });
    expect(cancel.messageType).toBe("Cancel");
  });

  it("null-geometry alerts are marked zones in the list, polygons as polygon", () => {
    const geomNull = features.find((f) => f.geometry === null)!;
    const poly = features.find((f) => f.geometry?.type === "Polygon")!;
    expect(parseSummary(geomNull, { dataMode: "live", censusMeta: meta }).geometrySource).toBe("zones");
    expect(parseSummary(poly, { dataMode: "live", censusMeta: meta }).geometrySource).toBe("polygon");
  });

  it("composeSource follows the spec order", () => {
    const base = { headline: "H.", instruction: "Do X.", description: "D ".repeat(400), event: "E" };
    expect(chooseComposeSource({ ...base, weaLong: "LONG", weaShort: "SHORT" })).toEqual({ composeSource: "LONG", origin: "CMAMlongtext" });
    expect(chooseComposeSource({ ...base, weaLong: null, weaShort: "SHORT" }).origin).toBe("CMAMtext");
    expect(chooseComposeSource({ ...base, weaLong: null, weaShort: null })).toEqual({ composeSource: "H. Do X.", origin: "headline+instruction" });
    const noInstr = chooseComposeSource({ ...base, weaLong: null, weaShort: null, instruction: null });
    expect(noInstr.composeSource.startsWith("H. D D")).toBe(true);
    expect(noInstr.composeSource.length).toBeLessThanOrEqual(3 + 300);
    expect(noInstr.origin).toBe("headline+description");
  });

  it("CMAM parameters are read when present (arrays of strings)", () => {
    const f: NwsFeature = {
      geometry: null,
      properties: { ...features[0]!.properties, parameters: { CMAMtext: ["Short text"], CMAMlongtext: ["Long text"] } },
    };
    const d = parseDetail(f, { dataMode: "live", censusMeta: meta });
    expect(d.sourceText.weaShort).toBe("Short text");
    expect(d.sourceText.weaLong).toBe("Long text");
    expect(d.sourceTextOrigin).toBe("CMAMlongtext");
  });

  it("impactAvailable uses SAME state codes and census meta", () => {
    expect(stateFipsFromSame({ geocode: { SAME: ["036081", "077532", "034003"] } })).toEqual(["36", "34"]);
    expect(impactAvailableFor({ geocode: { SAME: ["036081"] } }, meta)).toBe("tract");
    expect(impactAvailableFor({ geocode: { SAME: ["048111"] } }, meta)).toBe("none");
    expect(impactAvailableFor({ geocode: { SAME: ["048111"] } }, { ...meta, countyFallback: true })).toBe("county");
    expect(impactAvailableFor({ geocode: { SAME: ["077532"] } }, { ...meta, countyFallback: true })).toBe("none");
    expect(impactAvailableFor({ geocode: { SAME: ["036081"] } }, null)).toBe("none");
  });

  it("sorts WEA types first, then severity, then most recent", () => {
    const mk = (id: string, key: string | null, severity: string, sent: string) =>
      ({ ...parseSummary(features[0]!, { dataMode: "live", censusMeta: meta }), id, alertTypeKey: key, severity, sent });
    const out = sortAlerts([
      mk("a", null, "Extreme", "2026-12-13T01:00:00Z"),
      mk("b", "tornado_warning", "Severe", "2026-12-13T01:00:00Z"),
      mk("c", "flash_flood_warning", "Extreme", "2026-12-13T00:00:00Z"),
      mk("d", "flash_flood_warning", "Extreme", "2026-12-13T02:00:00Z"),
    ]);
    expect(out.map((a) => a.id)).toEqual(["d", "c", "b", "a"]);
  });
});

describe("alert type mapping (spec 8.1)", () => {
  const p = (event: string, extra: Record<string, unknown> = {}, text = "") => ({ event, parameters: extra, headline: text, description: null });
  it("maps WEA events and emergency tags", () => {
    expect(alertTypeKeyFor(p("Tornado Warning"))).toBe("tornado_warning");
    expect(alertTypeKeyFor(p("Tornado Warning", { tornadoDamageThreat: ["CATASTROPHIC"] }))).toBe("tornado_emergency");
    expect(alertTypeKeyFor(p("Flash Flood Warning"))).toBe("flash_flood_warning");
    expect(alertTypeKeyFor(p("Flash Flood Warning", { flashFloodDamageThreat: ["CATASTROPHIC"] }))).toBe("flash_flood_emergency");
    expect(alertTypeKeyFor(p("Flash Flood Warning", {}, "...FLASH FLOOD EMERGENCY FOR NEW YORK CITY..."))).toBe("flash_flood_emergency");
    expect(alertTypeKeyFor(p("Flash Flood Warning", { flashFloodDamageThreat: ["CONSIDERABLE"] }))).toBe("flash_flood_warning");
    expect(alertTypeKeyFor(p("Severe Thunderstorm Warning"))).toBe("severe_thunderstorm");
    expect(alertTypeKeyFor(p("Hurricane Warning"))).toBe("hurricane");
    expect(alertTypeKeyFor(p("Small Craft Advisory"))).toBeNull();
    expect(alertTypeKeyFor(p("Flood Warning"))).toBeNull();
  });
  it("every mapped key exists in the FCC template file", () => {
    const fccKeys = new Set((fccTemplates as { alertTypeKey: string }[]).map((t) => t.alertTypeKey));
    expect([...fccKeys].sort()).toEqual([...FCC_ALERT_TYPE_KEYS].sort());
  });
});

describe("NWS client: cache, stale, offline, demo, zones", () => {
  it("live: fetches with the required headers and caches for 60 s", async () => {
    let headers: HeadersInit | undefined;
    const deps = makeDeps({
      fetch: async (url, init) => {
        deps.calls.push(url);
        headers = init.headers;
        return json(sample);
      },
    });
    const c = createNwsClient(deps);
    const r1 = await c.getAlerts("live");
    expect(AlertsResponseSchema.safeParse(r1).success).toBe(true);
    expect(r1.dataMode).toBe("live");
    expect(r1.alerts).toHaveLength(features.length);
    expect(headers).toMatchObject({ "User-Agent": "(LastMile hackathon, contact pending)", Accept: "application/geo+json" });
    await c.getAlerts("live");
    expect(deps.calls).toHaveLength(1);
    deps.clock.t += CACHE_MS + 1;
    await c.getAlerts("live");
    expect(deps.calls).toHaveLength(2);
  });

  it("retries twice, then serves the last good copy (stale flag; stale mode after 10 min)", async () => {
    let fail = false;
    const deps = makeDeps({
      fetch: async (url) => {
        deps.calls.push(url);
        if (fail) throw new Error("down");
        return json(sample);
      },
    });
    const c = createNwsClient(deps);
    await c.getAlerts("live");
    fail = true;
    deps.clock.t += CACHE_MS + 1;
    const before = deps.calls.length;
    const r = await c.getAlerts("live");
    expect(deps.calls.length - before).toBe(3); // 1 try + 2 retries
    expect(r.stale).toBe(true);
    expect(r.dataMode).toBe("live");
    expect(r.alerts.length).toBe(features.length);
    deps.clock.t += STALE_AFTER_MS;
    const r2 = await c.getAlerts("live");
    expect(r2.dataMode).toBe("stale");
    expect(AlertsResponseSchema.safeParse(r2).success).toBe(true);
  });

  it("offline when NWS fails and nothing is cached", async () => {
    const c = createNwsClient(makeDeps({ fetch: async () => json({}, 503) }));
    const r = await c.getAlerts("live");
    expect(r.dataMode).toBe("offline");
    expect(r.alerts).toEqual([]);
    expect(r.warnings.join(" ")).toMatch(/Hurricane Ida replay/);
    expect(AlertsResponseSchema.safeParse(r).success).toBe(true);
  });

  it("demo mode serves the Ida snapshot and never calls NWS", async () => {
    const deps = makeDeps();
    const c = createNwsClient(deps);
    const list = await c.getAlerts("demo");
    expect(list.dataMode).toBe("demo");
    expect(list.alerts.map((a) => a.id)).toEqual(["demo-ida-nyc-2021"]);
    expect(AlertsResponseSchema.safeParse(list).success).toBe(true);
    const detail = await c.getAlertDetail("demo-ida-nyc-2021", "live");
    expect(detail?.demoNote).toMatch(/Iowa Environmental Mesonet/);
    expect(await c.getAlertDetail("demo-unknown", "demo")).toBeNull();
    expect(deps.calls).toHaveLength(0);
  });

  it("detail for a null-geometry alert unions its zone shapes", async () => {
    const f = { ...features.find((x) => x.geometry === null)! };
    const zoneUrls = Object.keys(zones);
    f.properties = { ...f.properties, affectedZones: zoneUrls };
    const deps = makeDeps({
      fetch: async (url) => {
        deps.calls.push(url);
        if (url.includes("/zones/")) return json(zones[url]);
        return json(f);
      },
    });
    const c = createNwsClient(deps);
    const d = await c.getAlertDetail(String(f.properties.id), "live");
    expect(d?.geometrySource).toBe("zones");
    expect(d?.geometry?.type).toMatch(/Polygon|MultiPolygon/);
    expect(AlertDetailSchema.safeParse(d).success).toBe(true);
    expect(deps.calls.filter((u) => u.includes("/zones/"))).toHaveLength(zoneUrls.length);
  });

  it("detail returns null on 404 and geometry none when zones fail", async () => {
    const c404 = createNwsClient(makeDeps({ fetch: async () => json({}, 404) }));
    expect(await c404.getAlertDetail("urn:oid:missing", "live")).toBeNull();
    const f = features.find((x) => x.geometry === null)!;
    const c = createNwsClient(makeDeps({ fetch: async (url) => (url.includes("/zones/") ? json({}, 500) : json(f)) }));
    const d = await c.getAlertDetail(String(f.properties.id), "live");
    expect(d?.geometry).toBeNull();
    expect(d?.geometrySource).toBe("none");
  });

  it("unionGeometries handles empty, single and multiple", () => {
    expect(unionGeometries([])).toBeNull();
    const sq = (x: number) => ({ type: "Polygon" as const, coordinates: [[[x, 0], [x + 1, 0], [x + 1, 1], [x, 1], [x, 0]]] });
    expect(unionGeometries([sq(0)])).toEqual(sq(0));
    expect(unionGeometries([sq(0), sq(0.5)])?.type).toBe("Polygon");
    expect(unionGeometries([sq(0), sq(5)])?.type).toBe("MultiPolygon");
  });
});
