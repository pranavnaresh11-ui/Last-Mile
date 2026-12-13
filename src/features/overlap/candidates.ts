/** Build overlap candidates from real data shapes. Pure: no fetch, no fs. */
import type { AlertDetail, Geometry } from "@/contracts";
import { isAreaGeometry, parseDetail, type NwsFeature } from "@/core/nws/parse";
import type { OverlapCandidate } from "./compute";

const str = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v : null);
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x !== "") : []);

/** An api.weather.gov alert Feature (from /alerts/active). Zone-only alerts have no shape here. */
export function candidateFromFeature(f: NwsFeature): OverlapCandidate {
  const p = f.properties ?? {};
  const d = parseDetail(f, { dataMode: "live", censusMeta: null, zoneGeometry: null });
  const geocode = (p.geocode && typeof p.geocode === "object" ? p.geocode : {}) as Record<string, unknown>;
  return {
    id: d.id,
    event: d.event,
    severity: d.severity,
    urgency: d.urgency,
    certainty: d.certainty,
    headline: d.headline,
    areaDesc: d.areaDesc,
    senderName: d.senderName,
    messageType: d.messageType,
    sent: d.sent,
    start: str(p.onset) ?? d.effective ?? (d.sent || null),
    end: str(p.ends) ?? d.expires,
    instruction: d.sourceText.instruction,
    geometry: d.geometry,
    ugc: strings(geocode.UGC),
    same: strings(geocode.SAME),
    references: d.references,
    sourceUrl: d.sourceUrl,
    origin: "live",
    note: null,
  };
}

/** A full alert (the alert page's own alert). Zone codes come from its feed Feature when there is one. */
export function candidateFromDetail(d: AlertDetail, fromFeed: OverlapCandidate | null): OverlapCandidate {
  return {
    id: d.id,
    event: d.event,
    severity: d.severity,
    urgency: d.urgency,
    certainty: d.certainty,
    headline: d.headline,
    areaDesc: d.areaDesc,
    senderName: d.senderName,
    messageType: d.messageType,
    sent: d.sent,
    start: fromFeed?.start ?? d.effective ?? (d.sent || null),
    end: fromFeed?.end ?? d.expires,
    instruction: d.sourceText.instruction,
    geometry: d.geometry,
    ugc: fromFeed?.ugc ?? [],
    same: fromFeed?.same ?? [],
    references: d.references,
    sourceUrl: d.sourceUrl,
    origin: d.dataMode === "demo" ? "demo" : "live",
    note: null,
  };
}

export const ARCHIVE_NOTE =
  "Archived warning polygon (Iowa Environmental Mesonet storm-based warning record). The record has the event, times and shape only: no instruction text or severity.";

/** IEM product text URL, the same source the demo alert links to. */
export const iemProductUrl = (productId: string) => `https://mesonet.agron.iastate.edu/api/1/nwstext/${encodeURIComponent(productId)}`;

/**
 * Archived storm-based warning polygons (data/demo/raw/sbw-*.geojson, IEM). Property names observed in
 * that file: product_id, event_label, utc_issue, utc_expire, locations, wfo, ugclist.
 */
export function candidatesFromArchive(json: unknown): OverlapCandidate[] {
  const feats = (json as { features?: unknown })?.features;
  if (!Array.isArray(feats)) return [];
  const out: OverlapCandidate[] = [];
  for (const f of feats as { properties?: Record<string, unknown>; geometry?: unknown }[]) {
    const p = f.properties ?? {};
    const productId = str(p.product_id);
    if (!productId || !isAreaGeometry(f.geometry)) continue;
    const g = f.geometry as Geometry;
    const wfo = str(p.wfo);
    out.push({
      id: productId,
      event: str(p.event_label) ?? "Unknown event",
      severity: "Unknown",
      urgency: "Unknown",
      certainty: "Unknown",
      headline: null,
      areaDesc: str(p.locations) ?? "",
      senderName: wfo ? `NWS office ${wfo}` : "National Weather Service",
      messageType: "Alert",
      sent: str(p.utc_issue) ?? "",
      start: str(p.utc_issue),
      end: str(p.utc_expire),
      instruction: null,
      geometry: { type: g.type, coordinates: g.coordinates },
      ugc: (str(p.ugclist) ?? "").split(",").map((s) => s.trim()).filter(Boolean),
      same: [],
      references: [],
      sourceUrl: iemProductUrl(productId),
      origin: "archive",
      note: ARCHIVE_NOTE,
    });
  }
  return out;
}
