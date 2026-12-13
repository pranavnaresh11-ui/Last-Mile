import "server-only";
import fs from "node:fs";
import path from "node:path";
import type { AlertDetail, AlertsResponse, DataMode } from "@/contracts";
import { createNwsClient, DEFAULT_USER_AGENT } from "./client";
import type { CensusMeta, NwsFeature } from "./parse";

/**
 * Live NWS feed (B-003, spec 8.1). Lane B owns src/core/nws/** since c1-stubs.
 * Signatures are fixed by spec 5.4: Lane A's routes call getAlertDetail directly.
 */
// Each read names its folder literally (path.join(process.cwd(), "data", ...)) so Turbopack traces only
// that file, not the whole project. Do not turn these back into one helper with a variable path.
function parseOrNull(read: () => string): unknown | null {
  try {
    return JSON.parse(read());
  } catch {
    return null;
  }
}

function readDemoAlertFile(): unknown | null {
  return parseOrNull(() => fs.readFileSync(path.join(process.cwd(), "data", "demo", "alert.json"), "utf8"));
}

function readCensusMetaFile(): CensusMeta | null {
  return parseOrNull(() => fs.readFileSync(path.join(process.cwd(), "data", "census", "meta.json"), "utf8")) as CensusMeta | null;
}

const client = createNwsClient({
  fetch: (url, init) => fetch(url, init),
  now: () => Date.now(),
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
  userAgent: process.env.NWS_USER_AGENT?.trim() || DEFAULT_USER_AGENT,
  readDemoAlert: readDemoAlertFile,
  readCensusMeta: readCensusMetaFile,
});

export function getAlerts(mode: "live" | "demo"): Promise<AlertsResponse> {
  return client.getAlerts(mode);
}

export function getAlertDetail(id: string, mode: DataMode): Promise<AlertDetail | null> {
  return client.getAlertDetail(id, mode);
}

/** Raw live features behind getAlerts("live") (same cache), for the overlapping-alerts check. */
export async function getLiveFeatures(): Promise<{ response: AlertsResponse; features: NwsFeature[]; fetchedAt: number | null }> {
  const response = await client.getAlerts("live");
  const last = client.lastLiveFeatures();
  return { response, features: last?.features ?? [], fetchedAt: last?.fetchedAt ?? null };
}
