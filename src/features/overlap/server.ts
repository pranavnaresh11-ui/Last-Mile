import "server-only";
import fs from "node:fs";
import path from "node:path";
import { getAlertDetail, getLiveFeatures } from "@/core/nws";
import { DEMO_ALERT_ID } from "@/features/alerts/filter";
import { findActionCues } from "./actions";
import { candidateFromDetail, candidateFromFeature, candidatesFromArchive } from "./candidates";
import { classifyPair, countOverlaps, findOverlaps, MIN_OVERLAP_KM2, sortItems, toItem, type OverlapCandidate } from "./compute";
import type { AlertOverlapsResponse, OverlapCountsResponse } from "./schema";

/** Zone-only alerts whose shape we fetch to turn "same county" into a real area check (each is NWS calls). */
export const MAX_ZONE_REFINES = 8;

// Literal path so the bundler traces only this file (see src/core/nws/index.ts).
function readArchive(): OverlapCandidate[] {
  try {
    return candidatesFromArchive(JSON.parse(fs.readFileSync(path.join(process.cwd(), "data", "demo", "raw", "sbw-okx-ida-2021.geojson"), "utf8")));
  } catch {
    return [];
  }
}

const ARCHIVE_SOURCE = "archived Hurricane Ida warning polygons from the same National Weather Service office that night (Iowa Environmental Mesonet)";

export class OverlapNotFound extends Error {}

function side(c: OverlapCandidate): AlertOverlapsResponse["self"] {
  const { geometry: _g, ugc: _u, same: _s, references: _r, ...rest } = c;
  void _g; void _u; void _s; void _r;
  return rest;
}

export async function alertOverlaps(id: string, mode: "live" | "demo"): Promise<AlertOverlapsResponse> {
  const checkedAt = new Date().toISOString();
  const notes: string[] = [];
  if (mode === "demo" || id.startsWith("demo-")) {
    const detail = await getAlertDetail(id, "demo");
    if (!detail) throw new OverlapNotFound(id);
    const self = candidateFromDetail(detail, null);
    const archive = readArchive().filter((c) => c.sourceUrl !== detail.sourceUrl);
    if (archive.length === 0) notes.push("The archived warning polygons (data/demo/raw) are missing, so nothing could be compared.");
    notes.push("Historical replay: these warnings were in effect on Sept 1 to 2, 2021, not now.");
    const { confirmed, possible } = findOverlaps(self, archive);
    return {
      alertId: id,
      mode: "demo",
      checkedAt,
      comparedWith: ARCHIVE_SOURCE,
      candidatesScanned: archive.length,
      self: side(self),
      selfCues: findActionCues(self.instruction),
      confirmed,
      possible,
      notes,
    };
  }

  const feed = await getLiveFeatures();
  const all = feed.features.map(candidateFromFeature);
  const fromFeed = all.find((c) => c.id === id) ?? null;
  const detail = await getAlertDetail(id, "live");
  if (!detail) throw new OverlapNotFound(id);
  const self = candidateFromDetail(detail, fromFeed);
  if (feed.response.dataMode === "offline") notes.push("Could not reach the National Weather Service, so no other alerts could be compared.");
  if (feed.response.stale) notes.push("The National Weather Service did not respond; compared with the last copy of active alerts we received.");
  if (!fromFeed) notes.push("This alert is not in the current active-alerts feed (it may have ended), so only area shapes were compared.");
  if (!self.geometry) notes.push("This alert has no map area, so overlaps come from shared zone and county codes only.");

  const others = all.filter((c) => c.id !== id);
  const { confirmed, possible } = findOverlaps(self, others);

  // Turn "same county" into a real area check by fetching zone shapes for a few of them.
  const keep: typeof possible = [];
  let refined = 0;
  let skipped = 0;
  const selfCues = findActionCues(self.instruction);
  for (const item of possible) {
    if (!self.geometry || refined >= MAX_ZONE_REFINES) {
      keep.push(item);
      if (self.geometry) skipped++;
      continue;
    }
    refined++;
    try {
      const d = await getAlertDetail(item.alert.id, "live");
      const base = others.find((c) => c.id === item.alert.id);
      if (!d?.geometry || !base) {
        keep.push(item);
        continue;
      }
      const m = classifyPair(self, { ...base, geometry: d.geometry });
      if (m && m.method === "polygon") confirmed.push(toItem(self, base, m, selfCues));
      // No shared area above the threshold: the zone shapes do not overlap this alert, so it is dropped.
    } catch {
      keep.push(item);
    }
  }
  if (refined > 0) notes.push(`Fetched forecast-zone shapes for ${refined} alert(s) that share a county, to check whether their areas really overlap (at least ${MIN_OVERLAP_KM2} km²).`);
  if (skipped > 0) notes.push(`${skipped} more alert(s) share a county but their zone shapes were not fetched (limit ${MAX_ZONE_REFINES} per view).`);

  return {
    alertId: id,
    mode: "live",
    checkedAt,
    comparedWith: "active alerts from the National Weather Service (api.weather.gov)",
    candidatesScanned: others.length,
    self: side(self),
    selfCues,
    confirmed: sortItems(confirmed),
    possible: sortItems(keep),
    notes,
  };
}

export async function overlapCounts(mode: "live" | "demo"): Promise<OverlapCountsResponse> {
  const checkedAt = new Date().toISOString();
  if (mode === "demo") {
    const counts: OverlapCountsResponse["counts"] = {};
    const archive = readArchive();
    const demo = await getAlertDetail(DEMO_ALERT_ID, "demo");
    if (demo) {
      const self = candidateFromDetail(demo, null);
      const others = archive.filter((c) => c.sourceUrl !== demo.sourceUrl);
      let confirmed = 0;
      let possible = 0;
      for (const c of others) {
        const m = classifyPair(self, c);
        if (m?.method === "same_county") possible++;
        else if (m) confirmed++;
      }
      counts[demo.id] = { confirmed, possible };
    }
    return { mode, checkedAt, counts, notes: ["Demo counts compare the Ida replay with archived warning polygons from the same night."] };
  }
  const feed = await getLiveFeatures();
  return {
    mode,
    checkedAt,
    counts: countOverlaps(feed.features.map(candidateFromFeature)),
    notes: feed.response.dataMode === "offline" ? ["Could not reach the National Weather Service."] : [],
  };
}
