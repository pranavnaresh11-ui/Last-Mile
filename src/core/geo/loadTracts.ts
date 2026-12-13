import "server-only";
import fs from "node:fs";
import path from "node:path";
import type { ImpactResult } from "@/contracts";
import { COUNTY_SPLIT_WARNING, type CensusUnits } from "./fallback";
import type { LanguageInfo, TractFeature } from "./types";

export interface CensusMeta {
  dataVintage: string;
  tableUsed: ImpactResult["tableUsed"];
  disaggregationNote?: string;
  states: { fips: string; name: string; tracts: boolean }[];
  countyFallback: boolean;
  /** Nationwide county fallback (A-014), written by scripts/census/build-counties.ts. */
  counties?: { file: string; tableUsed?: ImpactResult["tableUsed"]; sources?: Record<string, string> };
  languageCodes: Record<string, LanguageInfo>;
  builtAt?: string;
}

const CENSUS_DIR = path.join(process.cwd(), "data", "census");
const LANGUAGES_DIR = path.join(process.cwd(), "content", "languages");

let metaCache: CensusMeta | null = null;
let tractsCache: TractFeature[] | null = null;
let countiesCache: TractFeature[] | null = null;

export function loadCensusMeta(): CensusMeta | null {
  if (metaCache) return metaCache;
  const file = path.join(CENSUS_DIR, "meta.json");
  if (!fs.existsSync(file)) return null;
  metaCache = JSON.parse(fs.readFileSync(file, "utf8")) as CensusMeta;
  return metaCache;
}

/** All tract features for every state in meta.json, parsed once and cached in memory. */
export function loadTracts(): TractFeature[] {
  if (tractsCache) return tractsCache;
  const meta = loadCensusMeta();
  const out: TractFeature[] = [];
  for (const state of meta?.states ?? []) {
    if (!state.tracts) continue;
    const file = path.join(CENSUS_DIR, `tracts-${state.fips}.geojson`);
    if (!fs.existsSync(file)) continue;
    const fc = JSON.parse(fs.readFileSync(file, "utf8")) as { features: TractFeature[] };
    out.push(...fc.features);
  }
  tractsCache = out;
  return out;
}

/** Nationwide county units when meta.json has a counties block (A-014); empty otherwise. Parsed once and cached.
 *  Independent of countyFallback: that flag only drives Lane B's alert-list impactAvailable and is flipped once Lane B pins its test. */
export function loadCounties(): TractFeature[] {
  if (countiesCache) return countiesCache;
  const meta = loadCensusMeta();
  const file = meta?.counties?.file ? path.join(CENSUS_DIR, meta.counties.file) : null;
  countiesCache =
    file && fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, "utf8")) as { features: TractFeature[] }).features : [];
  return countiesCache;
}

/** Everything the tract-or-county router needs. */
export function loadCensusUnits(): CensusUnits {
  const meta = loadCensusMeta();
  return {
    tracts: loadTracts(),
    counties: loadCounties(),
    tractStates: new Set((meta?.states ?? []).filter((s) => s.tracts).map((s) => s.fips)),
  };
}

/** Warnings for county units: the split approximation, when the county file was built with one. */
export function countyWarnings(meta: CensusMeta): string[] {
  return meta.counties?.tableUsed === "C16001+B16001_puma_split" ? [COUNTY_SPLIT_WARNING] : [];
}

/** Language codes with a config file in content/languages (supportedByLastMile). Read fresh so new research files show up. */
export function loadLanguageConfigCodes(): Set<string> {
  if (!fs.existsSync(LANGUAGES_DIR)) return new Set();
  return new Set(
    fs
      .readdirSync(LANGUAGES_DIR)
      .filter((f) => f.endsWith(".json"))
      .map((f) => f.slice(0, -".json".length)),
  );
}

/** The split-method warning shown whenever tract groups were split by shares. */
export function splitWarning(meta: CensusMeta): string | null {
  if (meta.tableUsed === "C16001+B16001_puma_split") {
    return "Detailed languages (B16001) are published only for larger areas (PUMAs). Tract-level language groups (C16001) were split using each PUMA's detailed language shares; split margins of error are approximations.";
  }
  if (meta.tableUsed === "C16001+B16001_county_split") {
    return "Tract-level language groups (C16001) were split using county detailed language shares (B16001); split margins of error are approximations.";
  }
  return null;
}
