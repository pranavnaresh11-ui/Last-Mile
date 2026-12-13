import "server-only";
import fs from "node:fs";
import path from "node:path";
import type { ImpactRequest } from "@/contracts";
import { intersectUnits } from "@/core/geo/impact";
import { selectUnits } from "@/core/geo/fallback";
import { loadCensusUnits } from "@/core/geo/loadTracts";
import { resolveGeometry } from "@/core/geo/resolve";
import type { AgeDisabilityRecord } from "./acsSum";
import { aggregateAgeDisability, uncertaintyForHits, type DepthHit } from "./compute";
import type { ImpactDepthResponse } from "./schema";

interface AgeDisabilityFile {
  dataVintage: string;
  builtAt: string;
  tables: Record<string, string>;
  tracts: Record<string, AgeDisabilityRecord>;
}

const FILE = path.join(process.cwd(), "data", "census", "age-disability-ny.json");
let fileCache: AgeDisabilityFile | null | undefined;

/** data/census/age-disability-ny.json (built by scripts/census/age-disability.ts); null when not built. */
export function loadAgeDisability(): AgeDisabilityFile | null {
  if (fileCache !== undefined) return fileCache;
  fileCache = fs.existsSync(FILE) ? (JSON.parse(fs.readFileSync(FILE, "utf8")) as AgeDisabilityFile) : null;
  return fileCache;
}

const cache = new Map<string, ImpactDepthResponse>();

/** Read-only use of the Lane A engine: the same unit selection and area fractions as /api/impact/units. */
export async function impactDepthFor(req: ImpactRequest): Promise<ImpactDepthResponse | { error: "not_found" }> {
  const resolved = await resolveGeometry(req);
  const file = loadAgeDisability();
  const source = file ? { dataVintage: file.dataVintage, tables: file.tables, builtAt: file.builtAt } : null;
  if (!resolved.ok) {
    if (resolved.reason === "not_found") return { error: "not_found" };
    return { level: "none", units: [], ageDisability: aggregateAgeDisability([], file?.tracts ?? null), ageDisabilitySource: source };
  }
  const key = JSON.stringify(resolved.geometry);
  const hit = cache.get(key);
  if (hit) return hit;
  const selected = selectUnits(resolved.geometry, loadCensusUnits());
  const { hits } = intersectUnits(resolved.geometry, selected.units);
  const depthHits: DepthHit[] = hits;
  const out: ImpactDepthResponse = {
    level: hits.length === 0 ? "none" : selected.level,
    units: uncertaintyForHits(depthHits),
    ageDisability: aggregateAgeDisability(depthHits, file?.tracts ?? null),
    ageDisabilitySource: source,
  };
  if (cache.size > 50) cache.clear();
  cache.set(key, out);
  return out;
}
