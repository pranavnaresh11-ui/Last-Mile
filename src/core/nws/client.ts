/**
 * NWS client with injectable dependencies (fetch, clock, file readers) so the cache, stale and
 * offline paths are unit-testable. Not server-only by itself; src/core/nws/index.ts wires the
 * real dependencies on the server.
 */
import { featureCollection, union } from "@turf/turf";
import type { Feature, MultiPolygon, Polygon } from "geojson";
import {
  AlertDetailSchema,
  CONTRACT_VERSION,
  type AlertDetail,
  type AlertsResponse,
  type DataMode,
  type Geometry,
} from "@/contracts";
import { isAreaGeometry, parseDetail, parseSummary, sortAlerts, type CensusMeta, type NwsFeature, type NwsFeatureCollection } from "./parse";

export const NWS_BASE = "https://api.weather.gov";
export const ACTIVE_URL = `${NWS_BASE}/alerts/active?status=actual`;
export const DEFAULT_USER_AGENT = "(LastMile hackathon, contact pending)";
export const DEMO_PREFIX = "demo-";

export const CACHE_MS = 60_000;
export const STALE_AFTER_MS = 10 * 60_000;
export const TIMEOUT_MS = 8_000;
export const ZONE_TIMEOUT_MS = 5_000;
export const RETRY_DELAYS_MS = [500, 1500];
export const ZONE_CONCURRENCY = 8;

export interface NwsDeps {
  fetch: (url: string, init: RequestInit) => Promise<Response>;
  now: () => number;
  sleep: (ms: number) => Promise<void>;
  userAgent: string;
  /** data/demo/alert.json contents, or null if missing. */
  readDemoAlert: () => unknown | null;
  /** data/census/meta.json contents, or null if missing. */
  readCensusMeta: () => CensusMeta | null;
}

export class UpstreamError extends Error {}

export function createNwsClient(deps: NwsDeps) {
  let lastGood: { data: NwsFeatureCollection; fetchedAt: number } | null = null;
  const zoneCache = new Map<string, Geometry | null>();
  const detailCache = new Map<string, { at: number; detail: AlertDetail }>();

  async function fetchJson(url: string, timeoutMs: number, retries: number[]): Promise<unknown> {
    let lastErr: unknown;
    for (let attempt = 0; attempt <= retries.length; attempt++) {
      if (attempt > 0) await deps.sleep(retries[attempt - 1] ?? 0);
      try {
        const res = await deps.fetch(url, {
          headers: { "User-Agent": deps.userAgent, Accept: "application/geo+json" },
          signal: AbortSignal.timeout(timeoutMs),
          cache: "no-store",
        });
        if (res.status === 404) throw Object.assign(new UpstreamError("not found"), { status: 404 });
        if (!res.ok) throw new UpstreamError(`NWS returned HTTP ${res.status}`);
        return await res.json();
      } catch (err) {
        lastErr = err;
        if ((err as { status?: number }).status === 404) throw err;
      }
    }
    throw lastErr instanceof Error ? lastErr : new UpstreamError("NWS request failed");
  }

  function censusMeta(): CensusMeta | null {
    try {
      return deps.readCensusMeta();
    } catch {
      return null;
    }
  }

  function demoAlert(): AlertDetail | null {
    const raw = deps.readDemoAlert();
    if (!raw) return null;
    const parsed = AlertDetailSchema.safeParse(raw);
    return parsed.success ? parsed.data : null;
  }

  function demoResponse(): AlertsResponse {
    const demo = demoAlert();
    const fetchedAt = new Date(deps.now()).toISOString();
    if (!demo) {
      return {
        contractVersion: CONTRACT_VERSION,
        dataMode: "demo",
        fetchedAt,
        stale: false,
        alerts: [],
        warnings: ["The demo snapshot (data/demo/alert.json) is missing or invalid."],
      };
    }
    const { geometry: _g, sourceText: _s, sourceTextOrigin: _o, references: _r, replacedBy: _b, sourceUrl: _u, demoNote: _n, ...summary } = demo;
    void _g; void _s; void _o; void _r; void _b; void _u; void _n;
    return { contractVersion: CONTRACT_VERSION, dataMode: "demo", fetchedAt, stale: false, alerts: [summary], warnings: [] };
  }

  function toResponse(data: NwsFeatureCollection, fetchedAt: number, mode: DataMode, stale: boolean, warnings: string[]): AlertsResponse {
    const meta = censusMeta();
    const alerts = sortAlerts((data.features ?? []).map((f) => parseSummary(f, { dataMode: mode, censusMeta: meta })));
    return { contractVersion: CONTRACT_VERSION, dataMode: mode, fetchedAt: new Date(fetchedAt).toISOString(), stale, alerts, warnings };
  }

  async function getAlerts(mode: "live" | "demo"): Promise<AlertsResponse> {
    if (mode === "demo") return demoResponse();
    const now = deps.now();
    if (lastGood && now - lastGood.fetchedAt < CACHE_MS) return toResponse(lastGood.data, lastGood.fetchedAt, "live", false, []);
    try {
      const json = (await fetchJson(ACTIVE_URL, TIMEOUT_MS, RETRY_DELAYS_MS)) as NwsFeatureCollection;
      if (!json || !Array.isArray(json.features)) throw new UpstreamError("Unexpected NWS response shape");
      lastGood = { data: json, fetchedAt: deps.now() };
      return toResponse(json, lastGood.fetchedAt, "live", false, []);
    } catch {
      if (lastGood) {
        const old = deps.now() - lastGood.fetchedAt > STALE_AFTER_MS;
        return toResponse(lastGood.data, lastGood.fetchedAt, old ? "stale" : "live", true, [
          "The National Weather Service did not respond; showing the last copy we received.",
        ]);
      }
      return {
        contractVersion: CONTRACT_VERSION,
        dataMode: "offline",
        fetchedAt: new Date(deps.now()).toISOString(),
        stale: false,
        alerts: [],
        warnings: ["Could not reach the National Weather Service. Open the Hurricane Ida replay instead."],
      };
    }
  }

  async function zoneGeometry(url: string): Promise<Geometry | null> {
    if (zoneCache.has(url)) return zoneCache.get(url) ?? null;
    try {
      const z = (await fetchJson(url, ZONE_TIMEOUT_MS, [])) as { geometry?: unknown };
      const g = isAreaGeometry(z?.geometry) ? (z.geometry as Geometry) : null;
      zoneCache.set(url, g);
      return g;
    } catch {
      return null; // not cached: a later request may succeed
    }
  }

  /** Fetch zone shapes (max 8 at once) and union them into one area (spec 8.1). */
  async function unionZones(urls: string[]): Promise<Geometry | null> {
    const results: (Geometry | null)[] = new Array(urls.length).fill(null);
    let next = 0;
    async function worker() {
      while (next < urls.length) {
        const i = next++;
        results[i] = await zoneGeometry(urls[i] as string);
      }
    }
    await Promise.all(Array.from({ length: Math.min(ZONE_CONCURRENCY, urls.length) }, worker));
    return unionGeometries(results.filter((g): g is Geometry => g !== null));
  }

  async function getAlertDetail(id: string, mode: DataMode): Promise<AlertDetail | null> {
    if (mode === "demo" || id.startsWith(DEMO_PREFIX)) {
      const demo = demoAlert();
      return demo && demo.id === id ? demo : null;
    }
    const cached = detailCache.get(id);
    if (cached && deps.now() - cached.at < CACHE_MS) return cached.detail;
    let feature: NwsFeature;
    try {
      feature = (await fetchJson(`${NWS_BASE}/alerts/${encodeURIComponent(id)}`, TIMEOUT_MS, RETRY_DELAYS_MS)) as NwsFeature;
    } catch (err) {
      if ((err as { status?: number }).status === 404) return null;
      if (cached) return cached.detail;
      throw new UpstreamError("Could not reach the National Weather Service for this alert.");
    }
    if (!feature?.properties) return null;
    const zones = Array.isArray(feature.properties.affectedZones)
      ? feature.properties.affectedZones.filter((z): z is string => typeof z === "string")
      : [];
    const zoneGeom = !isAreaGeometry(feature.geometry) && zones.length ? await unionZones(zones) : null;
    const detail = parseDetail(feature, { dataMode: mode === "simulation" ? "simulation" : "live", censusMeta: censusMeta(), zoneGeometry: zoneGeom });
    detailCache.set(id, { at: deps.now(), detail });
    return detail;
  }

  /** Raw features of the last good live feed (call getAlerts("live") first). Used by the overlap check. */
  function lastLiveFeatures(): { features: NwsFeature[]; fetchedAt: number } | null {
    return lastGood ? { features: lastGood.data.features ?? [], fetchedAt: lastGood.fetchedAt } : null;
  }

  return { getAlerts, getAlertDetail, unionZones, lastLiveFeatures };
}

/** Union Polygon/MultiPolygon geometries with Turf. Returns null for an empty list. */
export function unionGeometries(geoms: Geometry[]): Geometry | null {
  if (geoms.length === 0) return null;
  if (geoms.length === 1) return geoms[0] ?? null;
  const feats = geoms.map(
    (g) => ({ type: "Feature", properties: {}, geometry: g as unknown as Polygon | MultiPolygon }) as Feature<Polygon | MultiPolygon>,
  );
  const merged = union(featureCollection(feats));
  if (!merged || !isAreaGeometry(merged.geometry)) return null;
  return { type: merged.geometry.type, coordinates: merged.geometry.coordinates as unknown[] };
}
