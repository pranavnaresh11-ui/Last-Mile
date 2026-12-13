import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import * as turf from "@turf/turf";
import mapshaper from "mapshaper";
import type { Feature, FeatureCollection, MultiPolygon, Polygon } from "geojson";
import { ACS_LANGUAGE_MAP } from "@/core/geo/languageCodes";

const ACS_YEAR = "2024";
const DATA_VINTAGE = "ACS 2020-2024 5-year";
const B16001_DAT_URL = `https://www2.census.gov/programs-surveys/acs/summary_file/${ACS_YEAR}/table-based-SF/data/5YRData/acsdt5y${ACS_YEAR}-b16001.dat`;
const C16001_DAT_URL = `https://www2.census.gov/programs-surveys/acs/summary_file/${ACS_YEAR}/table-based-SF/data/5YRData/acsdt5y${ACS_YEAR}-c16001.dat`;
const TRACT_TO_PUMA_URL =
  "https://www2.census.gov/geo/docs/maps-data/data/rel2020/2020_Census_Tract_to_2020_PUMA.txt";
const TIGER_URL = (stateFips: string) =>
  `https://www2.census.gov/geo/tiger/GENZ${ACS_YEAR}/shp/cb_${ACS_YEAR}_${stateFips}_tract_500k.zip`;

const STATE_NAMES: Record<string, string> = {
  "36": "New York",
  "34": "New Jersey",
  "09": "Connecticut",
};

function apiVarToDatCol(apiVar: string, suffix: "E" | "M"): string {
  const m = apiVar.match(/^([A-Z0-9]+)_(\d{3})[EM]$/);
  if (!m) throw new Error(`Unexpected ACS variable format: ${apiVar}`);
  return `${m[1]}_${suffix}${m[2]}`;
}

function parseNum(raw: string | undefined): number {
  if (!raw) return 0;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return 0;
  return n;
}

async function downloadFile(url: string, dest: string): Promise<void> {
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

type EstMoe = [number, number];

async function parseDatFiltered(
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

function loadTractToPuma(filePath: string, stateFips: string): Map<string, string> {
  const map = new Map<string, string>();
  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i]?.trim();
    if (!line) continue;
    const [st, cnty, trct, puma] = line.split(",");
    if (st !== stateFips || !cnty || !trct || !puma) continue;
    map.set(`${st}${cnty}${trct}`, `${st}${puma}`);
  }
  return map;
}

async function simplifyShapefileToGeoJson(
  zipPath: string,
  simplifyPct: string,
): Promise<FeatureCollection<Polygon | MultiPolygon>> {
  const cmd = `-i "${zipPath}" -simplify ${simplifyPct} keep-shapes -o precision=0.00001 format=geojson out.geojson`;
  const result = await mapshaper.applyCommands(cmd);
  const buf = result["out.geojson"] as Buffer | undefined;
  if (!buf) throw new Error("mapshaper produced no out.geojson");
  return JSON.parse(buf.toString("utf8")) as FeatureCollection<Polygon | MultiPolygon>;
}

function computeSharesFromRec(
  rec: Record<string, number>,
  langsByGroup: Map<string, (typeof ACS_LANGUAGE_MAP)[number][]>,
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

async function buildState(
  stateFips: string,
  rawDir: string,
  b16001Path: string,
  c16001Path: string,
  pumaRelPath: string,
) {
  const bCols = ["B16001_E001", "B16001_M001"];
  for (const lang of ACS_LANGUAGE_MAP) {
    bCols.push(apiVarToDatCol(lang.b16001Var, "E"));
    bCols.push(apiVarToDatCol(lang.b16001Var, "M"));
  }

  // In ACS 2024 5-year, B16001's finest published geography is PUMA (795P200US), plus State (0400000US) fallback
  const { rows: pumaB16001, hasTracts: b16001HasTracts } = await parseDatFiltered(
    b16001Path,
    `795P200US${stateFips}`,
    bCols,
  );
  const { rows: stateB16001 } = await parseDatFiltered(
    b16001Path,
    `0400000US${stateFips}`,
    bCols,
  );
  console.log(
    `State ${stateFips}: loaded ${pumaB16001.size} PUMAs and ${stateB16001.size} state row from B16001 (b16001HasTracts=${b16001HasTracts})`,
  );

  const tractToPuma = loadTractToPuma(pumaRelPath, stateFips);
  console.log(`State ${stateFips}: loaded ${tractToPuma.size} tract->PUMA mappings`);

  const langsByGroup = new Map<string, (typeof ACS_LANGUAGE_MAP)[number][]>();
  for (const lang of ACS_LANGUAGE_MAP) {
    const arr = langsByGroup.get(lang.c16001GroupVar) ?? [];
    arr.push(lang);
    langsByGroup.set(lang.c16001GroupVar, arr);
  }

  const pumaShares = new Map<string, Map<string, Map<string, number>>>();
  for (const [pumaId, rec] of pumaB16001) {
    pumaShares.set(pumaId, computeSharesFromRec(rec, langsByGroup));
  }
  const stateFallbackRec = stateB16001.get(stateFips);
  const stateFallbackShares = stateFallbackRec
    ? computeSharesFromRec(stateFallbackRec, langsByGroup)
    : undefined;

  // Parse tract-level C16001
  const cGroupVars = [...langsByGroup.keys()];
  const cCols = ["C16001_E001", "C16001_M001"];
  for (const gv of cGroupVars) {
    cCols.push(apiVarToDatCol(gv, "E"));
    cCols.push(apiVarToDatCol(gv, "M"));
  }
  const { rows: tractC16001 } = await parseDatFiltered(
    c16001Path,
    `1400000US${stateFips}`,
    cCols,
  );
  console.log(`State ${stateFips}: loaded ${tractC16001.size} tracts from C16001`);

  // Download & simplify TIGER tract shapefile
  const zipPath = path.join(rawDir, `cb_${ACS_YEAR}_${stateFips}_tract_500k.zip`);
  await downloadFile(TIGER_URL(stateFips), zipPath);

  let fc = await simplifyShapefileToGeoJson(zipPath, "10%");
  let joined = joinTracts(
    fc,
    tractC16001,
    tractToPuma,
    pumaShares,
    stateFallbackShares,
    cGroupVars,
    langsByGroup,
  );
  let jsonStr = JSON.stringify(joined);
  let sizeMb = Buffer.byteLength(jsonStr, "utf8") / (1024 * 1024);

  if (sizeMb > 14.5) {
    console.log(`State ${stateFips}: size ${sizeMb.toFixed(2)} MB > 14.5 MB, re-simplifying to 5%...`);
    fc = await simplifyShapefileToGeoJson(zipPath, "5%");
    joined = joinTracts(
      fc,
      tractC16001,
      tractToPuma,
      pumaShares,
      stateFallbackShares,
      cGroupVars,
      langsByGroup,
    );
    jsonStr = JSON.stringify(joined);
    sizeMb = Buffer.byteLength(jsonStr, "utf8") / (1024 * 1024);
  }

  const outPath = path.join(process.cwd(), "data", "census", `tracts-${stateFips}.geojson`);
  fs.writeFileSync(outPath, jsonStr, "utf8");
  console.log(`Wrote ${outPath}: ${joined.features.length} tracts, ${sizeMb.toFixed(2)} MB`);

  const spotChecks = joined.features
    .filter((f) => String(f.properties?.geoid ?? "").startsWith("36081"))
    .slice(0, 3)
    .map((f) => ({
      geoid: f.properties?.geoid,
      name: f.properties?.name,
      pop5: f.properties?.pop5,
      lepAll: f.properties?.lepAll,
      es: (f.properties?.lep as Record<string, EstMoe>)?.es,
      zh: (f.properties?.lep as Record<string, EstMoe>)?.zh,
      bn: (f.properties?.lep as Record<string, EstMoe>)?.bn,
      vi: (f.properties?.lep as Record<string, EstMoe>)?.vi,
    }));

  return {
    fips: stateFips,
    name: STATE_NAMES[stateFips] ?? stateFips,
    tracts: true,
    tractCount: joined.features.length,
    pumaCount: pumaB16001.size,
    sizeMb: Number(sizeMb.toFixed(2)),
    b16001HasTracts,
    spotChecks,
  };
}

function joinTracts(
  fc: FeatureCollection<Polygon | MultiPolygon>,
  tractC16001: Map<string, Record<string, number>>,
  tractToPuma: Map<string, string>,
  pumaShares: Map<string, Map<string, Map<string, number>>>,
  stateFallbackShares: Map<string, Map<string, number>> | undefined,
  cGroupVars: string[],
  langsByGroup: Map<string, (typeof ACS_LANGUAGE_MAP)[number][]>,
): FeatureCollection<Polygon | MultiPolygon> {
  const features: Feature<Polygon | MultiPolygon>[] = [];

  for (const feat of fc.features) {
    if (!feat.geometry) continue;
    const props = (feat.properties ?? {}) as Record<string, unknown>;
    const geoid = String(props.GEOID ?? "");
    const name = String(props.NAMELSAD ?? props.NAME ?? geoid);
    const pumaId = tractToPuma.get(geoid);
    const cRec = tractC16001.get(geoid);
    const sharesMap = (pumaId ? pumaShares.get(pumaId) : undefined) ?? stateFallbackShares;

    const areaM2 = Math.round(turf.area(feat));
    const pop5: EstMoe = cRec ? [cRec["C16001_E001"] ?? 0, cRec["C16001_M001"] ?? 0] : [0, 0];

    const lep: Record<string, EstMoe> = {};
    let lepAllEst = 0;
    let lepAllMoeSq = 0;

    if (cRec) {
      for (const gv of cGroupVars) {
        const gEst = cRec[apiVarToDatCol(gv, "E")] ?? 0;
        const gMoe = cRec[apiVarToDatCol(gv, "M")] ?? 0;
        lepAllEst += gEst;
        lepAllMoeSq += gMoe * gMoe;

        const langs = langsByGroup.get(gv) ?? [];
        if (langs.length === 1) {
          const code = langs[0]!.code;
          if (gEst > 0 || gMoe > 0) {
            lep[code] = [gEst, gMoe];
          }
        } else {
          const shares = sharesMap?.get(gv);
          for (const l of langs) {
            const share = shares?.get(l.code) ?? 0;
            if (share <= 0 || gEst <= 0) continue;
            const est = Number((gEst * share).toFixed(2));
            const moe = Number((gMoe * share).toFixed(2));
            if (est > 0) {
              lep[l.code] = [est, moe];
            }
          }
        }
      }
    }

    const lepAll: EstMoe = [
      Number(lepAllEst.toFixed(2)),
      Number(Math.sqrt(lepAllMoeSq).toFixed(2)),
    ];

    features.push({
      type: "Feature",
      geometry: feat.geometry,
      properties: {
        geoid,
        name,
        areaM2,
        pop5,
        lepAll,
        lep,
      },
    });
  }

  return { type: "FeatureCollection", features };
}

async function main() {
  const args = process.argv.slice(2);
  const statesArgIdx = args.indexOf("--states");
  const stateList =
    statesArgIdx >= 0 && args[statesArgIdx + 1]
      ? args[statesArgIdx + 1]!.split(",").map((s) => s.trim())
      : ["36"];

  const root = process.cwd();
  const rawDir = path.join(root, "data", "census", "raw");
  fs.mkdirSync(rawDir, { recursive: true });

  const b16001Path = path.join(rawDir, `acsdt5y${ACS_YEAR}-b16001.dat`);
  const c16001Path = path.join(rawDir, `acsdt5y${ACS_YEAR}-c16001.dat`);
  const pumaRelPath = path.join(rawDir, "2020_Census_Tract_to_2020_PUMA.txt");
  await downloadFile(B16001_DAT_URL, b16001Path);
  await downloadFile(C16001_DAT_URL, c16001Path);
  await downloadFile(TRACT_TO_PUMA_URL, pumaRelPath);

  const statesMeta = [];
  for (const st of stateList) {
    const info = await buildState(st, rawDir, b16001Path, c16001Path, pumaRelPath);
    statesMeta.push(info);
  }

  const languageCodes = Object.fromEntries(
    ACS_LANGUAGE_MAP.map((m) => [
      m.code,
      {
        name: m.name,
        censusLabel: m.censusLabel,
        isGroup: m.isGroup,
        fccTemplateLanguage: m.fccTemplateLanguage,
        splitMethod: m.directInC16001 ? "direct" : "county_share_split",
      },
    ]),
  );

  const meta = {
    dataVintage: DATA_VINTAGE,
    acsYear: ACS_YEAR,
    tableUsed: "C16001+B16001_county_split",
    disaggregationNote:
      "ACS 2020-2024 5-year B16001 is published at PUMA level (795P200US) and above, not tract or county level. Tract C16001 broad groups are split using exact 2020 Tract-to-PUMA B16001 shares (finer than county level in NYC).",
    sources: {
      b16001: B16001_DAT_URL,
      c16001: C16001_DAT_URL,
      tractToPuma: TRACT_TO_PUMA_URL,
      tigerPattern: `https://www2.census.gov/geo/tiger/GENZ${ACS_YEAR}/shp/cb_${ACS_YEAR}_<state>_tract_500k.zip`,
    },
    states: statesMeta.map(({ fips, name, tracts, tractCount, pumaCount, sizeMb }) => ({
      fips,
      name,
      tracts,
      tractCount,
      pumaCount,
      sizeMb,
    })),
    countyFallback: false,
    languageCodes,
    builtAt: new Date().toISOString(),
  };

  const metaPath = path.join(root, "data", "census", "meta.json");
  fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2) + "\n", "utf8");
  console.log("Wrote metadata to:", metaPath);
  for (const s of statesMeta) {
    console.log(`Spot checks (${s.name}):`, JSON.stringify(s.spotChecks, null, 2));
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
