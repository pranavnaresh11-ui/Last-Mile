import "server-only";
import type { AlertSummary, GapSummary, Geometry } from "@/contracts";
import { getAlertDetail, getAlerts } from "@/core/nws";
import { UpstreamError } from "@/core/nws/client";
import { gapSummaryFor } from "./resolve";

export const GAP_CACHE_MS = 10 * 60_000;
const DETAIL_CONCURRENCY = 6;

let cache: { at: number; value: GapSummary } | null = null;

/** For tests only. */
export function resetGapSummaryCache(): void {
  cache = null;
}

/** Active, WEA-type (has an FCC template type) alerts that have a mapped area. Pure. */
export function gapCandidates(alerts: AlertSummary[]): AlertSummary[] {
  return alerts.filter((a) => a.alertTypeKey !== null && a.geometrySource !== "none" && a.messageType !== "Cancel");
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i] as T);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

/**
 * Live gap summary (A-014), cached in memory for 10 minutes.
 * Throws UpstreamError when the NWS feed is unreachable and Lane B's client has no cached copy (dataMode "offline").
 */
export async function getLiveGapSummary(now: () => number = Date.now): Promise<GapSummary> {
  if (cache && now() - cache.at < GAP_CACHE_MS) return cache.value;

  const feed = await getAlerts("live");
  if (feed.dataMode === "offline") throw new UpstreamError("NWS active alerts feed unavailable");

  const candidates = gapCandidates(feed.alerts);
  let failed = 0;
  const geometries = await mapLimit(candidates, DETAIL_CONCURRENCY, async (a): Promise<Geometry | null> => {
    try {
      return (await getAlertDetail(a.id, "live"))?.geometry ?? null;
    } catch (err) {
      if (!(err instanceof UpstreamError)) throw err;
      failed++;
      return null;
    }
  });

  const notes: string[] = [];
  if (feed.stale) notes.push(`The NWS feed could not be refreshed; this uses the last copy fetched at ${feed.fetchedAt}.`);
  if (failed > 0) notes.push(`${failed} alert area(s) could not be loaded from NWS and are not included.`);

  const value = gapSummaryFor(
    geometries.filter((g): g is Geometry => g !== null),
    candidates.length,
    new Date(now()).toISOString(),
    notes,
  );
  cache = { at: now(), value };
  return value;
}
