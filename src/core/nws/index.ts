import "server-only";
import fs from "node:fs";
import path from "node:path";
import type { AlertDetail, AlertsResponse, DataMode } from "@/contracts";
import { createNwsClient, DEFAULT_USER_AGENT } from "./client";
import type { CensusMeta } from "./parse";

/**
 * Live NWS feed (B-003, spec 8.1). Lane B owns src/core/nws/** since c1-stubs.
 * Signatures are fixed by spec 5.4: Lane A's routes call getAlertDetail directly.
 */
function readJson(rel: string): unknown | null {
  try {
    return JSON.parse(fs.readFileSync(path.join(process.cwd(), rel), "utf8"));
  } catch {
    return null;
  }
}

const client = createNwsClient({
  fetch: (url, init) => fetch(url, init),
  now: () => Date.now(),
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
  userAgent: process.env.NWS_USER_AGENT?.trim() || DEFAULT_USER_AGENT,
  readDemoAlert: () => readJson("data/demo/alert.json"),
  readCensusMeta: () => readJson("data/census/meta.json") as CensusMeta | null,
});

export function getAlerts(mode: "live" | "demo"): Promise<AlertsResponse> {
  return client.getAlerts(mode);
}

export function getAlertDetail(id: string, mode: DataMode): Promise<AlertDetail | null> {
  return client.getAlertDetail(id, mode);
}
