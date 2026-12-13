// Shared helpers for the Census build scripts (build.ts = tracts, build-counties.ts = county fallback).
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import mapshaper from "mapshaper";
import type { FeatureCollection, MultiPolygon, Polygon } from "geojson";
import { ACS_LANGUAGE_MAP } from "@/core/geo/languageCodes";

export const ACS_YEAR = "2024";
export const DATA_VINTAGE = "ACS 2020-2024 5-year";
export const B16001_DAT_URL = `https://www2.census.gov/programs-surveys/acs/summary_file/${ACS_YEAR}/table-based-SF/data/5YRData/acsdt5y${ACS_YEAR}-b16001.dat`;
export const C16001_DAT_URL = `https://www2.census.gov/programs-surveys/acs/summary_file/${ACS_YEAR}/table-based-SF/data/5YRData/acsdt5y${ACS_YEAR}-c16001.dat`;
export const B16002_DAT_URL = `https://www2.census.gov/programs-surveys/acs/summary_file/${ACS_YEAR}/table-based-SF/data/5YRData/acsdt5y${ACS_YEAR}-b16002.dat`;
export const TRACT_TO_PUMA_URL =
  "https://www2.census.gov/geo/docs/maps-data/data/rel2020/2020_Census_Tract_to_2020_PUMA.txt";

export type EstMoe = [number, number];
export type LanguageMeta = (typeof ACS_LANGUAGE_MAP)[number];

export function apiVarToDatCol(apiVar: string, suffix: "E" | "M"): string {
  const m = apiVar.match(/^([A-Z0-9]+)_(\d{3})[EM]$/);
  if (!m) throw new Error(`Unexpected ACS variable format: ${apiVar}`);
  return `${m[1]}_${suffix}${m[2]}`;
}

/** Summary-file numbers. Negative values are Census jam values (e.g. -555555555 = "controlled, no MOE"), read as 0. */
export function parseNum(raw: string | undefined): number {
  if (!raw) return 0;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return 0;
  return n;
}

export async function downloadFile(url: string, dest: string): Promise<void> {
  if (fs.existsSync(dest) && fs.statSync(dest).size > 0) {
    console.log(`Using cached ${path.basename(dest)}`);
    return;
  }
  console.log(`Downloading ${url}...`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to download ${url}: ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(dest, buf);
  console.log(`Saved ${path.basename(dest)} (${(buf.length / 1024 / 1024).toFixed(2)} MB)`);
}

/** Rows of a table-based summary file (.dat, pipe-separated) whose GEO_ID starts with geoPrefix, keyed by the part after "US". */
export async function parseDatFiltered(
  filePath: string,
  geoPrefix: string,
  wantedCols: string[],
): Promise<{
  rows: Map<string, Record<string, number>>;
  hasTracts: boolean;
}> {
  const rows = new Map<string, Record<string, number>>();
  let hasTracts = false;
  const rl = readline.createInterface({
    input: fs.createReadStream(filePath, { encoding: "utf8" }),
    crlfDelay: Infinity,
  });

  let colIdx: Record<string, number> | null = null;
  for await (const line of rl) {
    if (!colIdx) {
      const headers = line.split("|");
      colIdx = {};
      for (const col of wantedCols) {
        const idx = headers.indexOf(col);
        if (idx === -1) throw new Error(`Column ${col} not found in ${filePath}`);
        colIdx[col] = idx;
      }
      continue;
    }
    if (line.startsWith("1400000US")) hasTracts = true;
    if (!line.startsWith(geoPrefix)) continue;

    const parts = line.split("|");
    const geoIdFull = parts[0]!;
    const geoid = geoIdFull.slice(geoIdFull.indexOf("US") + 2);
    const rec: Record<string, number> = {};
    for (const col of wantedCols) {
      rec[col] = parseNum(parts[colIdx[col]!]);
    }
    rows.set(geoid, rec);
  }
  return { rows, hasTracts };
}

/** Tract GEOID -> state+PUMA id from the 2020 relationship file. Pass a state FIPS to filter, or null for every state. */
export function loadTractToPuma(filePath: string, stateFips: string | null): Map<string, string> {
  const map = new Map<string, string>();
  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i]?.trim();
    if (!line) continue;
    const [st, cnty, trct, puma] = line.split(",");
    if ((stateFips !== null && st !== stateFips) || !st || !cnty || !trct || !puma) continue;
    map.set(`${st}${cnty}${trct}`, `${st}${puma}`);
  }
  return map;
}

export async function simplifyShapefileToGeoJson(
  zipPath: string,
  simplifyPct: string,
): Promise<FeatureCollection<Polygon | MultiPolygon>> {
  const cmd = `-i "${zipPath}" -simplify ${simplifyPct} keep-shapes -o precision=0.00001 format=geojson out.geojson`;
  const result = await mapshaper.applyCommands(cmd);
  const buf = result["out.geojson"] as Buffer | undefined;
  if (!buf) throw new Error("mapshaper produced no out.geojson");
  return JSON.parse(buf.toString("utf8")) as FeatureCollection<Polygon | MultiPolygon>;
}

/** C16001 group variable -> the detailed B16001 languages inside it. */
export function languagesByGroup(): Map<string, LanguageMeta[]> {
  const langsByGroup = new Map<string, LanguageMeta[]>();
  for (const lang of ACS_LANGUAGE_MAP) {
    const arr = langsByGroup.get(lang.c16001GroupVar) ?? [];
    arr.push(lang);
    langsByGroup.set(lang.c16001GroupVar, arr);
  }
  return langsByGroup;
}

/** B16001 columns (total + every mapped language, estimate and MOE). */
export function b16001Cols(): string[] {
  const cols = ["B16001_E001", "B16001_M001"];
  for (const lang of ACS_LANGUAGE_MAP) {
    cols.push(apiVarToDatCol(lang.b16001Var, "E"));
    cols.push(apiVarToDatCol(lang.b16001Var, "M"));
  }
  return cols;
}

/** C16001 columns (population 5+ and every less-than-very-well group, estimate and MOE). */
export function c16001Cols(groupVars: string[]): string[] {
  const cols = ["C16001_E001", "C16001_M001"];
  for (const gv of groupVars) {
    cols.push(apiVarToDatCol(gv, "E"));
    cols.push(apiVarToDatCol(gv, "M"));
  }
  return cols;
}

/** Each detailed language's share of its C16001 group, from one B16001 record. Single-language groups get share 1. */
export function computeSharesFromRec(
  rec: Record<string, number>,
  langsByGroup: Map<string, LanguageMeta[]>,
): Map<string, Map<string, number>> {
  const groupMap = new Map<string, Map<string, number>>();
  for (const [groupVar, langs] of langsByGroup) {
    const shares = new Map<string, number>();
    if (langs.length === 1) {
      shares.set(langs[0]!.code, 1);
    } else {
      let sum = 0;
      for (const l of langs) sum += rec[apiVarToDatCol(l.b16001Var, "E")] ?? 0;
      for (const l of langs) {
        const val = rec[apiVarToDatCol(l.b16001Var, "E")] ?? 0;
        shares.set(l.code, sum > 0 ? val / sum : 0);
      }
    }
    groupMap.set(groupVar, shares);
  }
  return groupMap;
}

/**
 * Split one area's C16001 groups into detailed languages by shares (estimate and MOE both times the share;
 * the MOE is an approximation). lepAll = sum of groups, MOE root-sum-square. Same rule as the tract build.
 */
export function splitGroups(
  cRec: Record<string, number> | undefined,
  shares: Map<string, Map<string, number>> | undefined,
  groupVars: string[],
  langsByGroup: Map<string, LanguageMeta[]>,
): { pop5: EstMoe; lepAll: EstMoe; lep: Record<string, EstMoe> } {
  const pop5: EstMoe = cRec ? [cRec["C16001_E001"] ?? 0, cRec["C16001_M001"] ?? 0] : [0, 0];
  const lep: Record<string, EstMoe> = {};
  let lepAllEst = 0;
  let lepAllMoeSq = 0;
  if (cRec) {
    for (const gv of groupVars) {
      const gEst = cRec[apiVarToDatCol(gv, "E")] ?? 0;
      const gMoe = cRec[apiVarToDatCol(gv, "M")] ?? 0;
      lepAllEst += gEst;
      lepAllMoeSq += gMoe * gMoe;
      const langs = langsByGroup.get(gv) ?? [];
      if (langs.length === 1) {
        if (gEst > 0 || gMoe > 0) lep[langs[0]!.code] = [gEst, gMoe];
      } else {
        const groupShares = shares?.get(gv);
        for (const l of langs) {
          const share = groupShares?.get(l.code) ?? 0;
          if (share <= 0 || gEst <= 0) continue;
          const est = Number((gEst * share).toFixed(2));
          const moe = Number((gMoe * share).toFixed(2));
          if (est > 0) lep[l.code] = [est, moe];
        }
      }
    }
  }
  const lepAll: EstMoe = [Number(lepAllEst.toFixed(2)), Number(Math.sqrt(lepAllMoeSq).toFixed(2))];
  return { pop5, lepAll, lep };
}

/**
 * B16002 (household language by household limited English speaking status), A-015.
 * Line 001 = all households. Each language group (Spanish, French/Haitian/Cajun, ... , Other and unspecified) has a
 * "Limited English speaking household" child line; those lines are 004, 007, 010, ... 037 (every third line from 004).
 * "English only" (002) has no limited child line.
 */
export const B16002_LIMITED_LINES = Array.from({ length: 12 }, (_, i) => 4 + 3 * i);

const line3 = (n: number) => String(n).padStart(3, "0");

export function b16002Cols(): string[] {
  const cols = ["B16002_E001", "B16002_M001"];
  for (const n of B16002_LIMITED_LINES) cols.push(`B16002_E${line3(n)}`, `B16002_M${line3(n)}`);
  return cols;
}

/** hh = all households and the sum of every limited-English-speaking-household line. MOE of the sum = sqrt(sum of squared MOEs) (Census approximation). Undefined when the area has no B16002 row. */
export function computeHh(rec: Record<string, number> | undefined): { total: EstMoe; limited: EstMoe } | undefined {
  if (!rec) return undefined;
  let est = 0;
  let moeSq = 0;
  for (const n of B16002_LIMITED_LINES) {
    est += rec[`B16002_E${line3(n)}`] ?? 0;
    const m = rec[`B16002_M${line3(n)}`] ?? 0;
    moeSq += m * m;
  }
  return {
    total: [rec["B16002_E001"] ?? 0, rec["B16002_M001"] ?? 0],
    limited: [est, Number(Math.sqrt(moeSq).toFixed(2))],
  };
}
