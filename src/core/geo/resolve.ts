import "server-only";
import fs from "node:fs";
import path from "node:path";
import {
  AlertDetailSchema,
  CONTRACT_VERSION,
  COPY,
  type AlertDetail,
  type DataMode,
  type FeatureCollection,
  type Geometry,
  type ImpactRequest,
  type ImpactResult,
} from "@/contracts";
import { getAlertDetail } from "@/core/nws";
import { computeImpact, computeImpactUnits } from "./impact";
import { loadCensusMeta, loadLanguageConfigCodes, loadTracts, splitWarning } from "./loadTracts";

export const DEMO_ALERT_ID = "demo-ida-nyc-2021";

let demoAlert: AlertDetail | null = null;

/** The demo snapshot is Lane A's own file (A-004), so read it directly; everything else goes through Lane B's NWS module. */
export async function loadAlert(id: string, mode: DataMode): Promise<AlertDetail | null> {
  if (id === DEMO_ALERT_ID) {
    if (!demoAlert) {
      const file = path.join(process.cwd(), "data", "demo", "alert.json");
      demoAlert = AlertDetailSchema.parse(JSON.parse(fs.readFileSync(file, "utf8")));
    }
    return demoAlert;
  }
  return getAlertDetail(id, mode);
}

export type ResolvedGeometry =
  | { ok: true; geometry: Geometry }
  | { ok: false; reason: "not_found" | "no_geometry" };

export async function resolveGeometry(req: ImpactRequest): Promise<ResolvedGeometry> {
  if (req.geometry) return { ok: true, geometry: req.geometry };
  const alert = await loadAlert(req.alertId ?? "", req.mode);
  if (!alert) return { ok: false, reason: "not_found" };
  if (!alert.geometry) return { ok: false, reason: "no_geometry" };
  return { ok: true, geometry: alert.geometry };
}

function emptyResult(mode: DataMode, warning: string): ImpactResult {
  const zero = { estimate: 0, moe: 0, low: 0, high: 0 };
  const meta = loadCensusMeta();
  return {
    contractVersion: CONTRACT_VERSION,
    mode,
    level: "none",
    unitsIntersected: 0,
    polygonAreaKm2: 0,
    totals: { population5plus: zero, lepAll: zero, lepSpanish: zero, lepOtherThanSpanish: zero, lepNoFccTemplate: zero },
    templateGapShare: null,
    households: null,
    languages: [],
    tableUsed: meta?.tableUsed ?? "C16001",
    dataVintage: meta?.dataVintage ?? "unavailable",
    disclaimer: COPY.impactDisclaimer,
    warnings: [warning],
  };
}

const impactCache = new Map<string, ImpactResult>();
const unitsCache = new Map<string, FeatureCollection>();

export async function impactFor(req: ImpactRequest): Promise<ImpactResult | { error: "not_found" }> {
  const resolved = await resolveGeometry(req);
  if (!resolved.ok) {
    if (resolved.reason === "not_found") return { error: "not_found" };
    return emptyResult(req.mode, "This alert has no polygon, so impact cannot be estimated.");
  }
  const meta = loadCensusMeta();
  if (!meta) return emptyResult(req.mode, "Census data is not loaded.");

  const key = `${req.mode}|${JSON.stringify(resolved.geometry)}`;
  const cached = impactCache.get(key);
  if (cached) return cached;

  const warning = splitWarning(meta);
  const result = computeImpact(resolved.geometry, loadTracts(), {
    languageConfigs: loadLanguageConfigCodes(),
    level: "tract",
    dataVintage: meta.dataVintage,
    tableUsed: meta.tableUsed,
    mode: req.mode,
    languageInfo: meta.languageCodes,
    extraWarnings: warning ? [warning] : [],
  });
  if (impactCache.size > 200) impactCache.clear();
  impactCache.set(key, result);
  return result;
}

export async function impactUnitsFor(
  req: ImpactRequest,
): Promise<{ level: "tract" | "none"; units: FeatureCollection } | { error: "not_found" }> {
  const resolved = await resolveGeometry(req);
  if (!resolved.ok) {
    if (resolved.reason === "not_found") return { error: "not_found" };
    return { level: "none", units: { type: "FeatureCollection", features: [] } };
  }
  const key = JSON.stringify(resolved.geometry);
  let units = unitsCache.get(key);
  if (!units) {
    units = computeImpactUnits(resolved.geometry, loadTracts());
    if (unitsCache.size > 50) unitsCache.clear();
    unitsCache.set(key, units);
  }
  return { level: "tract", units };
}
