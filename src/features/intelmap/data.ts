"use client";

import { useQueries } from "@tanstack/react-query";
import { useMemo } from "react";
import type { AlertSummary, DataMode, Geometry } from "@/contracts";
import { queryKeys } from "@/hooks/api";
import { api } from "@/lib/client/api";
import { DEMO_INCIDENT_ID } from "@/lib/routes";
import { severityRank } from "@/features/alerts/filter";
import { STATUS_FORMATS, verdictFrom, type FormatVerdict, type MessageStatus } from "./logic";
import type { MapWarning } from "./MapCanvas";

/** How many live warning polygons are drawn at once. The rest stay listed in Incident Command. */
export const MAX_LIVE_POLYGONS = 20;

/**
 * The warnings this screen can draw: the Ida replay in demo mode; in live mode, active NWS alerts that carry
 * their own polygon, most severe first. Zone-based alerts have no polygon in the feed and are not drawn.
 */
export function mapCandidates(alerts: AlertSummary[] | undefined, mode: "live" | "demo"): AlertSummary[] {
  if (!alerts) return [];
  if (mode === "demo") return alerts.filter((a) => a.geometrySource !== "none");
  return alerts
    .filter((a) => a.id !== DEMO_INCIDENT_ID && a.geometrySource === "polygon")
    .sort((a, b) => severityRank(a.severity) - severityRank(b.severity) || b.sent.localeCompare(a.sent))
    .slice(0, MAX_LIVE_POLYGONS);
}

/** Polygons for every candidate warning (one detail request each, cached five minutes). */
export function useWarningGeometries(candidates: AlertSummary[], mode: DataMode): { warnings: MapWarning[]; pending: number; failed: number } {
  const results = useQueries({
    queries: candidates.map((a) => ({
      queryKey: queryKeys.alert(a.id, mode),
      queryFn: ({ signal }: { signal: AbortSignal }) => api.alert(a.id, mode, signal),
      staleTime: 5 * 60_000,
    })),
  });
  // The query results are compared by their data, so the list is rebuilt only when a polygon actually arrives.
  const key = results.map((r) => (r.data ? "1" : r.isError ? "x" : "0")).join("");
  return useMemo(() => {
    const warnings: MapWarning[] = [];
    let pending = 0;
    let failed = 0;
    results.forEach((r, i) => {
      const summary = candidates[i];
      if (!summary) return;
      if (r.isError) failed += 1;
      else if (!r.data) pending += 1;
      const geometry: Geometry | null = r.data?.alert.geometry ?? null;
      if (geometry) warnings.push({ id: summary.id, title: summary.event, geometry });
    });
    return { warnings, pending, failed };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, candidates]);
}

/**
 * Real gate results for the languages Last Mile can draft, per format. Only the Ida replay has stored
 * results (data/demo/compose, served by /api/compose in demo mode); for any other warning nothing is
 * requested and the status is "No draft yet". Verdicts are read from the server, never assumed.
 */
export function useMessageStatuses(alertId: string | null, mode: "live" | "demo", supportedCodes: string[]): Record<string, MessageStatus> {
  const enabled = alertId === DEMO_INCIDENT_ID && mode === "demo";
  const pairs = useMemo(() => (enabled ? supportedCodes.flatMap((code) => STATUS_FORMATS.map((f) => ({ code, ...f }))) : []), [enabled, supportedCodes]);
  const results = useQueries({
    queries: pairs.map((p) => ({
      queryKey: ["map-message-status", alertId, p.code, p.format] as const,
      queryFn: () => api.compose({ alertId: alertId as string, mode: "demo", languageCode: p.code, format: p.format, translator: "llm" }),
      staleTime: 10 * 60_000,
      retry: false,
    })),
  });
  const key = results.map((r) => (r.data ? `${r.data.status}:${r.data.final.token ? 1 : 0}` : r.isError ? "x" : "0")).join("|");
  return useMemo(() => {
    const out: Record<string, MessageStatus> = {};
    if (!enabled) return out;
    for (const code of supportedCodes) {
      const mine = pairs.map((p, i) => ({ p, r: results[i] })).filter((x) => x.p.code === code);
      if (mine.some((x) => x.r?.isPending)) {
        out[code] = { kind: "loading" };
        continue;
      }
      out[code] = {
        kind: "results",
        verdicts: mine.map(({ p, r }) => {
          const verdict: FormatVerdict = r?.data ? verdictFrom(r.data) : { kind: "unavailable", reason: "No stored result for this format." };
          return { format: p.format, label: p.label, verdict };
        }),
      };
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled, supportedCodes, pairs]);
}
