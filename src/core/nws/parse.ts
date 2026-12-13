/**
 * Pure parsing of api.weather.gov alert Features into contract shapes (spec 8.1).
 * No fetch, no fs: the client passes data in, so tests run on saved samples.
 * Field names below were observed on real responses on 2026-12-13 (docs/decisions/B.md, B-003).
 */
import type { AlertDetail, AlertSummary, DataMode, Geometry } from "@/contracts";
import { alertTypeKeyFor } from "./alertTypes";

export interface NwsFeature {
  id?: string;
  type?: string;
  geometry: { type: string; coordinates: unknown[] } | null;
  properties: Record<string, unknown>;
}

export interface NwsFeatureCollection {
  type?: string;
  features: NwsFeature[];
  updated?: string;
}

/** Minimal view of data/census/meta.json needed to decide impactAvailable. */
export interface CensusMeta {
  states: { fips: string; tracts: boolean }[];
  countyFallback: boolean;
}

const str = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v : null);

function params(p: Record<string, unknown>): Record<string, unknown> {
  const v = p.parameters;
  return v && typeof v === "object" ? (v as Record<string, unknown>) : {};
}

/** NWS parameter values are arrays of strings; return the joined text or null. */
function paramText(parameters: Record<string, unknown>, key: string): string | null {
  const v = parameters[key];
  if (Array.isArray(v)) {
    const parts = v.filter((x): x is string => typeof x === "string" && x.trim() !== "");
    return parts.length ? parts.join(" ") : null;
  }
  return str(v);
}

export function isAreaGeometry(g: unknown): g is Geometry {
  return (
    !!g &&
    typeof g === "object" &&
    ((g as { type?: unknown }).type === "Polygon" || (g as { type?: unknown }).type === "MultiPolygon") &&
    Array.isArray((g as { coordinates?: unknown }).coordinates)
  );
}

/** references is an array of {"@id","identifier","sender","sent"} objects; the contract wants identifier strings. */
export function referenceIds(p: Record<string, unknown>): string[] {
  const refs = p.references;
  if (!Array.isArray(refs)) return [];
  const out: string[] = [];
  for (const r of refs) {
    if (typeof r === "string") out.push(r);
    else if (r && typeof r === "object") {
      const id = str((r as Record<string, unknown>).identifier) ?? str((r as Record<string, unknown>)["@id"]);
      if (id) out.push(id);
    }
  }
  return out;
}

/** State FIPS codes from geocode.SAME ("0SSCCC"). Marine zones (SS >= 57) are not states. */
export function stateFipsFromSame(p: Record<string, unknown>): string[] {
  const geocode = p.geocode as { SAME?: unknown } | undefined;
  const same = Array.isArray(geocode?.SAME) ? geocode.SAME : [];
  const states = new Set<string>();
  for (const code of same) {
    if (typeof code !== "string" || !/^\d{6}$/.test(code)) continue;
    const fips = code.slice(1, 3);
    if (Number(fips) >= 1 && Number(fips) <= 56) states.add(fips);
  }
  return [...states];
}

/**
 * impactAvailable (spec 8.1): "tract" when the alert touches a state with tract data,
 * else "county" when the nationwide county fallback exists, else "none".
 * We use the alert's own SAME county codes rather than a bbox test: they are exact and need no geometry.
 */
export function impactAvailableFor(p: Record<string, unknown>, meta: CensusMeta | null): AlertSummary["impactAvailable"] {
  if (!meta) return "none";
  const states = stateFipsFromSame(p);
  if (states.some((s) => meta.states.some((m) => m.fips === s && m.tracts))) return "tract";
  if (meta.countyFallback && states.length > 0) return "county";
  return "none";
}

type ComposeChoice = { composeSource: string; origin: AlertDetail["sourceTextOrigin"] };

/** composeSource order (spec 8.1): CMAMlongtext, CMAMtext, headline + instruction, headline + first 300 chars of description. */
export function chooseComposeSource(t: {
  weaLong: string | null;
  weaShort: string | null;
  headline: string | null;
  instruction: string | null;
  description: string | null;
  event: string;
}): ComposeChoice {
  if (t.weaLong) return { composeSource: t.weaLong, origin: "CMAMlongtext" };
  if (t.weaShort) return { composeSource: t.weaShort, origin: "CMAMtext" };
  const head = t.headline ?? t.event;
  if (t.instruction) return { composeSource: `${head} ${t.instruction}`.replace(/\s+/g, " ").trim(), origin: "headline+instruction" };
  const desc = (t.description ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
  // The contract has no separate origin for this last fallback; it is the headline+instruction family with no instruction.
  return { composeSource: `${head} ${desc}`.trim(), origin: "headline+instruction" };
}

function messageType(v: unknown): AlertSummary["messageType"] {
  return v === "Update" || v === "Cancel" ? v : "Alert";
}

export interface ParseOptions {
  dataMode: DataMode;
  censusMeta: CensusMeta | null;
}

export function parseSummary(f: NwsFeature, opts: ParseOptions): AlertSummary {
  const p = f.properties ?? {};
  const prm = params(p);
  const event = str(p.event) ?? "Unknown event";
  const headline = str(p.headline);
  const description = str(p.description);
  const hasGeom = isAreaGeometry(f.geometry);
  const zones = Array.isArray(p.affectedZones) ? p.affectedZones.filter((z) => typeof z === "string") : [];
  const keyInputs = { event, parameters: prm, headline, description };
  const alertTypeKey = alertTypeKeyFor(keyInputs);
  return {
    id: str(p.id) ?? str(f.id) ?? "unknown",
    version: str(p.sent) ?? "",
    event,
    alertTypeKey,
    isEmergencyTag: alertTypeKey === "flash_flood_emergency" || alertTypeKey === "tornado_emergency",
    headline,
    severity: str(p.severity) ?? "Unknown",
    urgency: str(p.urgency) ?? "Unknown",
    certainty: str(p.certainty) ?? "Unknown",
    areaDesc: str(p.areaDesc) ?? "",
    senderName: str(p.senderName) ?? "National Weather Service",
    messageType: messageType(p.messageType),
    sent: str(p.sent) ?? "",
    effective: str(p.effective),
    expires: str(p.expires),
    // In the list we do not fetch zone shapes (98% of live alerts have none); "zones" means the
    // detail view will build the area from forecast zones.
    geometrySource: hasGeom ? "polygon" : zones.length > 0 ? "zones" : "none",
    impactAvailable: impactAvailableFor(p, opts.censusMeta),
    dataMode: opts.dataMode,
  };
}

export function parseDetail(
  f: NwsFeature,
  opts: ParseOptions & { zoneGeometry?: Geometry | null },
): AlertDetail {
  const p = f.properties ?? {};
  const prm = params(p);
  const summary = parseSummary(f, opts);
  const weaShort = paramText(prm, "CMAMtext");
  const weaLong = paramText(prm, "CMAMlongtext");
  const headline = str(p.headline);
  const description = str(p.description);
  const instruction = str(p.instruction);
  const { composeSource, origin } = chooseComposeSource({ weaLong, weaShort, headline, instruction, description, event: summary.event });
  let geometry: Geometry | null = null;
  let geometrySource: AlertSummary["geometrySource"] = "none";
  if (isAreaGeometry(f.geometry)) {
    geometry = { type: f.geometry.type as Geometry["type"], coordinates: f.geometry.coordinates };
    geometrySource = "polygon";
  } else if (opts.zoneGeometry) {
    geometry = opts.zoneGeometry;
    geometrySource = "zones";
  }
  return {
    ...summary,
    geometrySource,
    geometry,
    sourceText: { weaShort, weaLong, headline, description, instruction, composeSource },
    sourceTextOrigin: origin,
    references: referenceIds(p),
    replacedBy: str(p.replacedBy),
    sourceUrl: str(p["@id"]) ?? str(f.id) ?? `https://api.weather.gov/alerts/${encodeURIComponent(summary.id)}`,
    demoNote: null,
  };
}

const SEVERITY = ["Extreme", "Severe", "Moderate", "Minor", "Unknown"];

/** Sort (spec 8.1): WEA types first, then severity, then most recent. */
export function sortAlerts(alerts: AlertSummary[]): AlertSummary[] {
  const rank = (s: string) => {
    const i = SEVERITY.indexOf(s);
    return i === -1 ? SEVERITY.length : i;
  };
  return [...alerts].sort(
    (a, b) =>
      Number(b.alertTypeKey !== null) - Number(a.alertTypeKey !== null) ||
      rank(a.severity) - rank(b.severity) ||
      (Date.parse(b.sent) || 0) - (Date.parse(a.sent) || 0),
  );
}
