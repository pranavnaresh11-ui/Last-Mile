// UpdateLock's NWS lookups, built on Lane B's NWS module (src/core/nws, read-only for Lane A).
// Fetch and the User-Agent are injected so tests can mock them; the route wires the real ones.
import type { AlertDetail } from "@/contracts";
import { ACTIVE_URL, TIMEOUT_MS } from "@/core/nws/client";
import { referenceIds } from "@/core/nws/parse";
import type { ActiveReference, CurrencyDeps, LiveAlertSnapshot } from "./currency";

export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

/** GET /alerts/active (same URL and headers as Lane B's client), reduced to ids and references. */
export function activeReferencesFetcher(fetchFn: FetchLike, userAgent: string, timeoutMs = TIMEOUT_MS): () => Promise<ActiveReference[]> {
  return async () => {
    const res = await fetchFn(ACTIVE_URL, {
      headers: { "User-Agent": userAgent, Accept: "application/geo+json" },
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`NWS returned HTTP ${res.status}`);
    const body = (await res.json()) as { features?: unknown };
    if (!Array.isArray(body.features)) throw new Error("NWS /alerts/active had no features array");
    const out: ActiveReference[] = [];
    for (const f of body.features as { id?: unknown; properties?: Record<string, unknown> }[]) {
      const p = f?.properties;
      if (!p) continue;
      const id = typeof p.id === "string" ? p.id : typeof f.id === "string" ? f.id : null;
      if (id) out.push({ id, references: referenceIds(p) });
    }
    return out;
  };
}

/** Adapts Lane B's getAlertDetail (null on 404, throws UpstreamError when unreachable). */
export function alertSnapshotFetcher(getAlertDetail: (id: string) => Promise<AlertDetail | null>): CurrencyDeps["getAlert"] {
  return async (id: string): Promise<LiveAlertSnapshot | null> => {
    const d = await getAlertDetail(id);
    return d ? { id: d.id, messageType: d.messageType, replacedBy: d.replacedBy, expires: d.expires } : null;
  };
}
