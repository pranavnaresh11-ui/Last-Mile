// A-014: nationwide county fallback (BUILD_SPEC 8.3 step 8).
// Usage: pnpm exec tsx scripts/census/build-counties.ts   (run after data:census; updates data/census/meta.json in place)
//
// Facts checked against the real 2024 5-year summary files before writing this (see docs/decisions/A.md):
// - B16001 (detailed languages) has NO county rows (summary levels 010, 040, 314, 330, 500, 795 only).
// - C16001 (broad language groups) HAS county rows: 3,222 lines with GEO_ID prefix 0500000US (50 states, DC, PR).
// So each county's C16001 groups are used directly, and multi-language groups are split into detailed
// languages with B16001 PUMA shares, weighted by each tract's C16001 group count (tract -> PUMA from the
// 2020 relationship file). Counties with no matched tracts use their state's B16001 shares.
import fs from "node:fs";
import path from "node:path";
import * as turf from "@turf/turf";
import type { Feature, MultiPolygon, Polygon } from "geojson";
import {
  ACS_YEAR,
  B16001_DAT_URL,
  B16002_DAT_URL,
  C16001_DAT_URL,
  DATA_VINTAGE,
  TRACT_TO_PUMA_URL,
  apiVarToDatCol,
  b16001Cols,
  b16002Cols,
  computeHh,
  c16001Cols,
  computeSharesFromRec,
  downloadFile,
  languagesByGroup,
  loadTractToPuma,
  parseDatFiltered,
  simplifyShapefileToGeoJson,
  splitGroups,
} from "./lib";

const COUNTY_BOUNDARY_URL = `https://www2.census.gov/geo/tiger/GENZ${ACS_YEAR}/shp/cb_${ACS_YEAR}_us_county_20m.zip`;
const OUT_FILE = "counties-us.geojson";
const MAX_MB = 8;

type Shares = Map<string, Map<string, number>>;

async function main() {
  const root = process.cwd();
  const censusDir = path.join(root, "data", "census");
  const rawDir = path.join(censusDir, "raw");
  fs.mkdirSync(rawDir, { recursive: true });

  const b16001Path = path.join(rawDir, `acsdt5y${ACS_YEAR}-b16001.dat`);
  const c16001Path = path.join(rawDir, `acsdt5y${ACS_YEAR}-c16001.dat`);
  const b16002Path = path.join(rawDir, `acsdt5y${ACS_YEAR}-b16002.dat`);
  const pumaRelPath = path.join(rawDir, "2020_Census_Tract_to_2020_PUMA.txt");
  const zipPath = path.join(rawDir, `cb_${ACS_YEAR}_us_county_20m.zip`);
  await downloadFile(B16001_DAT_URL, b16001Path);
  await downloadFile(C16001_DAT_URL, c16001Path);
  await downloadFile(B16002_DAT_URL, b16002Path);
  await downloadFile(TRACT_TO_PUMA_URL, pumaRelPath);
  await downloadFile(COUNTY_BOUNDARY_URL, zipPath);

  const langsByGroup = languagesByGroup();
  const groupVars = [...langsByGroup.keys()];
  const multiGroups = groupVars.filter((gv) => (langsByGroup.get(gv)?.length ?? 0) > 1);

  // Confirm (again, at build time) that B16001 has no county rows, so nobody silently starts relying on it.
  const { rows: b16001Counties } = await parseDatFiltered(b16001Path, "0500000US", ["B16001_E001"]);
  if (b16001Counties.size > 0) {
    console.warn(`NOTE: B16001 now has ${b16001Counties.size} county rows; consider using them directly.`);
  }

  const bCols = b16001Cols();
  const { rows: pumaB16001 } = await parseDatFiltered(b16001Path, "795P200US", bCols);
  const { rows: stateB16001 } = await parseDatFiltered(b16001Path, "0400000US", bCols);
  const pumaShares = new Map<string, Shares>();
  for (const [id, rec] of pumaB16001) pumaShares.set(id, computeSharesFromRec(rec, langsByGroup));
  const stateShares = new Map<string, Shares>();
  for (const [id, rec] of stateB16001) stateShares.set(id, computeSharesFromRec(rec, langsByGroup));
  console.log(`B16001: ${pumaB16001.size} PUMA rows, ${stateB16001.size} state rows`);

  const cCols = c16001Cols(groupVars);
  const { rows: countyC16001 } = await parseDatFiltered(c16001Path, "0500000US", cCols);
  const { rows: tractC16001 } = await parseDatFiltered(c16001Path, "1400000US", cCols);
  console.log(`C16001: ${countyC16001.size} county rows, ${tractC16001.size} tract rows`);

  // County-level B16002 (households, A-015): county rows (0500000US) exist, used directly.
  const { rows: countyB16002 } = await parseDatFiltered(b16002Path, "0500000US", b16002Cols());
  console.log(`B16002: ${countyB16002.size} county rows`);

  const tractToPuma = loadTractToPuma(pumaRelPath, null);
  console.log(`Tract->PUMA: ${tractToPuma.size} mappings`);

  // Tract-weighted PUMA shares per county: acc[county][group][lang] += tractGroupEst * pumaShare.
  const acc = new Map<string, Map<string, Map<string, number>>>();
  for (const [tractId, rec] of tractC16001) {
    const pumaId = tractToPuma.get(tractId);
    const shares = pumaId ? pumaShares.get(pumaId) : undefined;
    if (!shares) continue;
    const countyId = tractId.slice(0, 5);
    let c = acc.get(countyId);
    if (!c) acc.set(countyId, (c = new Map()));
    for (const gv of multiGroups) {
      const w = rec[apiVarToDatCol(gv, "E")] ?? 0;
      if (w <= 0) continue;
      let g = c.get(gv);
      if (!g) c.set(gv, (g = new Map()));
      for (const [code, share] of shares.get(gv) ?? []) g.set(code, (g.get(code) ?? 0) + w * share);
    }
  }

  let pumaWeightedCounties = 0;
  const stateShareCounties: string[] = [];
  function countyShares(countyId: string): Shares | undefined {
    const state = stateShares.get(countyId.slice(0, 2));
    const c = acc.get(countyId);
    if (!c) {
      stateShareCounties.push(countyId);
      return state;
    }
    pumaWeightedCounties++;
    const out: Shares = new Map();
    for (const gv of groupVars) {
      const g = c.get(gv);
      const sum = g ? [...g.values()].reduce((a, b) => a + b, 0) : 0;
      if (!g || sum <= 0) {
        // No tract in this county has people in this group: fall back to the state's shares for the group.
        const s = state?.get(gv);
        if (s) out.set(gv, s);
        continue;
      }
      out.set(gv, new Map([...g].map(([code, v]) => [code, v / sum])));
    }
    return out;
  }

  const countyFeatures = (pct: string) => simplifyShapefileToGeoJson(zipPath, pct);
  let simplifyPct = "100%";
  let fc = await countyFeatures(simplifyPct);
  const sampleProps = Object.keys(fc.features[0]?.properties ?? {});
  console.log(`Boundary fields: ${sampleProps.join(", ")}`);

  const build = () => {
    pumaWeightedCounties = 0;
    stateShareCounties.length = 0;
    const features: Feature<Polygon | MultiPolygon>[] = [];
    let missing = 0;
    for (const feat of fc.features) {
      if (!feat.geometry) continue;
      const p = (feat.properties ?? {}) as Record<string, unknown>;
      const geoid = String(p.GEOID ?? "");
      const cRec = countyC16001.get(geoid);
      if (!cRec) missing++;
      const stusps = p.STUSPS ? `, ${String(p.STUSPS)}` : "";
      const name = `${String(p.NAMELSAD ?? p.NAME ?? geoid)}${stusps}`;
      const { pop5, lepAll, lep } = splitGroups(cRec, countyShares(geoid), groupVars, langsByGroup);
      const hh = computeHh(countyB16002.get(geoid));
      features.push({
        type: "Feature",
        geometry: feat.geometry,
        properties: { geoid, name, areaM2: Math.round(turf.area(feat)), pop5, lepAll, lep, ...(hh ? { hh } : {}) },
      });
    }
    const json = JSON.stringify({ type: "FeatureCollection", features });
    return { features, json, missing, sizeMb: Buffer.byteLength(json, "utf8") / (1024 * 1024) };
  };

  let out = build();
  if (out.sizeMb > MAX_MB) {
    simplifyPct = "40%";
    console.log(`Size ${out.sizeMb.toFixed(2)} MB > ${MAX_MB} MB, re-simplifying to ${simplifyPct}`);
    fc = await countyFeatures(simplifyPct);
    out = build();
  }
  fs.writeFileSync(path.join(censusDir, OUT_FILE), out.json, "utf8");
  console.log(
    `Wrote ${OUT_FILE}: ${out.features.length} counties, ${out.sizeMb.toFixed(2)} MB; ${out.missing} without a C16001 row; ` +
      `${pumaWeightedCounties} PUMA-weighted, ${stateShareCounties.length} state-share fallback`,
  );

  const spot = out.features
    .filter((f) => ["48201", "48141", "06037"].includes(String(f.properties?.geoid)))
    .map((f) => ({ geoid: f.properties?.geoid, name: f.properties?.name, pop5: f.properties?.pop5, lepAll: f.properties?.lepAll, es: f.properties?.lep?.es, vi: f.properties?.lep?.vi }));
  console.log("Spot checks:", JSON.stringify(spot, null, 2));

  const metaPath = path.join(censusDir, "meta.json");
  const meta = JSON.parse(fs.readFileSync(metaPath, "utf8")) as Record<string, unknown>;
  meta.countyFallback = true;
  meta.counties = {
    file: OUT_FILE,
    level: "county",
    dataVintage: DATA_VINTAGE,
    tableUsed: "C16001+B16001_puma_split",
    unitCount: out.features.length,
    countiesWithoutC16001Row: out.missing,
    pumaWeightedShareCounties: pumaWeightedCounties,
    stateShareFallbackCounties: stateShareCounties.length,
    stateShareFallbackStates: [...new Set(stateShareCounties.map((c) => c.slice(0, 2)))].sort(),
    sizeMb: Number(out.sizeMb.toFixed(2)),
    simplify:
      simplifyPct === "100%"
        ? "no extra simplification (the 1:20,000,000 file is already generalized); mapshaper keep-shapes, coordinate precision 0.00001"
        : `mapshaper -simplify ${simplifyPct} keep-shapes, coordinate precision 0.00001`,
    method:
      "County C16001 language groups (0500000US rows) used directly; multi-language groups split into detailed languages using B16001 PUMA shares weighted by each tract's C16001 group count (2020 Tract-to-PUMA file), or the state's B16001 shares when no tract matched. Split MOE = group MOE x share (approximation). B16001 has no county rows in ACS 2020-2024 5-year.",
    sources: {
      c16001: C16001_DAT_URL,
      b16002: B16002_DAT_URL,
      b16001: B16001_DAT_URL,
      tractToPuma: TRACT_TO_PUMA_URL,
      boundaries: COUNTY_BOUNDARY_URL,
      boundaryVintage: `${ACS_YEAR} cartographic boundary file, counties, 1:20,000,000`,
    },
    builtAt: new Date().toISOString(),
  };
  fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2) + "\n", "utf8");
  console.log("Updated", metaPath);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
