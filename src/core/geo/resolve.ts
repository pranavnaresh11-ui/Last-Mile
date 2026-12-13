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
  type GapSummary,
  type Geometry,
  type ImpactRequest,
  type ImpactResult,
} from "@/contracts";
import { getAlertDetail } from "@/core/nws";
import { computeGapSummary, computeImpactWithFallback, selectUnits, type FallbackOptions } from "./fallback";
import { computeImpactUnits, impactUnitsLabel } from "./impact";
import { countyWarnings, loadCensusMeta, loadCensusUnits, loadLanguageConfigCodes, splitWarning, type CensusMeta } from "./loadTracts";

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

function fallbackOptions(meta: CensusMeta, mode: DataMode): FallbackOptions {
  const warning = splitWarning(meta);
  return {
    languageConfigs: loadLanguageConfigCodes(),
    dataVintage: meta.dataVintage,
    tableUsed: meta.tableUsed,
    mode,
    languageInfo: meta.languageCodes,
    tractWarnings: warning ? [warning] : [],
    countyWarnings: countyWarnings(meta),
  };
}

const impactCache = new Map<string, ImpactResult>();
const unitsCache = new Map<string, { level: "tract" | "county" | "none"; units: FeatureCollection; countLabel?: string }>();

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

  const { result } = computeImpactWithFallback(resolved.geometry, loadCensusUnits(), fallbackOptions(meta, req.mode));
  if (impactCache.size > 200) impactCache.clear();
  impactCache.set(key, result);
  return result;
}

export async function impactUnitsFor(
  req: ImpactRequest,
): Promise<{ level: "tract" | "county" | "none"; units: FeatureCollection; countLabel?: string } | { error: "not_found" }> {
  const resolved = await resolveGeometry(req);
  if (!resolved.ok) {
    if (resolved.reason === "not_found") return { error: "not_found" };
    return { level: "none", units: { type: "FeatureCollection", features: [] } };
  }
  const key = JSON.stringify(resolved.geometry);
  let cached = unitsCache.get(key);
  if (!cached) {
    const selected = selectUnits(resolved.geometry, loadCensusUnits());
    const units = computeImpactUnits(resolved.geometry, selected.units);
    // ImpactUnitsResponse.level has no "mixed": a mixed area is labeled with its coarser level.
    const level =
      units.features.length === 0 ? "none" : selected.level === "tract" ? "tract" : "county";
    cached = { level, units, countLabel: impactUnitsLabel(units) };
    if (unitsCache.size > 50) unitsCache.clear();
    unitsCache.set(key, cached);
  }
  return cached;
}

/** Gap summary over already-resolved alert geometries (A-014). The live fetching and 10-minute cache live in ./liveGap. */
export function gapSummaryFor(
  polygons: Geometry[],
  activeAlertsConsidered: number,
  computedAt: string,
  extraNotes: string[] = [],
): GapSummary {
  const meta = loadCensusMeta();
  if (!meta) {
    const zero = { estimate: 0, moe: 0, low: 0, high: 0 };
    return {
      contractVersion: CONTRACT_VERSION,
      computedAt,
      activeAlertsConsidered,
      alertsWithImpact: 0,
      lepOtherThanSpanish: zero,
      lepNoFccTemplate: zero,
      level: "none",
      note: ["Census data is not loaded, so no estimate is available.", ...extraNotes].join(" "),
    };
  }
  return computeGapSummary(
    { polygons, activeAlertsConsidered, computedAt, extraNotes },
    loadCensusUnits(),
    fallbackOptions(meta, "live"),
  );
}
