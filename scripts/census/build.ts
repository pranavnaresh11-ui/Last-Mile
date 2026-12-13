import fs from "node:fs";
import path from "node:path";
import * as turf from "@turf/turf";
import type { Feature, FeatureCollection, MultiPolygon, Polygon } from "geojson";
import { ACS_LANGUAGE_MAP } from "@/core/geo/languageCodes";
import {
  ACS_YEAR,
  B16001_DAT_URL,
  B16002_DAT_URL,
  C16001_DAT_URL,
  DATA_VINTAGE,
  TRACT_TO_PUMA_URL,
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
  type EstMoe,
  type LanguageMeta,
} from "./lib";

const TIGER_URL = (stateFips: string) =>
  `https://www2.census.gov/geo/tiger/GENZ${ACS_YEAR}/shp/cb_${ACS_YEAR}_${stateFips}_tract_500k.zip`;

const STATE_NAMES: Record<string, string> = {
  "36": "New York",
  "34": "New Jersey",
  "09": "Connecticut",
};

async function buildState(
  stateFips: string,
  rawDir: string,
  b16001Path: string,
  c16001Path: string,
  b16002Path: string,
  pumaRelPath: string,
) {
  const bCols = b16001Cols();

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

  const langsByGroup = languagesByGroup();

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
  const cCols = c16001Cols(cGroupVars);
  const { rows: tractC16001 } = await parseDatFiltered(
    c16001Path,
    `1400000US${stateFips}`,
    cCols,
  );
  console.log(`State ${stateFips}: loaded ${tractC16001.size} tracts from C16001`);

  // Tract-level B16002 (households, A-015)
  const { rows: tractB16002 } = await parseDatFiltered(b16002Path, `1400000US${stateFips}`, b16002Cols());
  console.log(`State ${stateFips}: loaded ${tractB16002.size} tracts from B16002`);

  // Download & simplify TIGER tract shapefile
  const zipPath = path.join(rawDir, `cb_${ACS_YEAR}_${stateFips}_tract_500k.zip`);
  await downloadFile(TIGER_URL(stateFips), zipPath);

  let fc = await simplifyShapefileToGeoJson(zipPath, "10%");
  let joined = joinTracts(
    fc,
    tractC16001,
    tractB16002,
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
      tractB16002,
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
  tractB16002: Map<string, Record<string, number>>,
  tractToPuma: Map<string, string>,
  pumaShares: Map<string, Map<string, Map<string, number>>>,
  stateFallbackShares: Map<string, Map<string, number>> | undefined,
  cGroupVars: string[],
  langsByGroup: Map<string, LanguageMeta[]>,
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
    const { pop5, lepAll, lep } = splitGroups(cRec, sharesMap, cGroupVars, langsByGroup);
    const hh = computeHh(tractB16002.get(geoid));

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
        ...(hh ? { hh } : {}),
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
  const b16002Path = path.join(rawDir, `acsdt5y${ACS_YEAR}-b16002.dat`);
  const pumaRelPath = path.join(rawDir, "2020_Census_Tract_to_2020_PUMA.txt");
  await downloadFile(B16001_DAT_URL, b16001Path);
  await downloadFile(C16001_DAT_URL, c16001Path);
  await downloadFile(B16002_DAT_URL, b16002Path);
  await downloadFile(TRACT_TO_PUMA_URL, pumaRelPath);

  const statesMeta = [];
  for (const st of stateList) {
    const info = await buildState(st, rawDir, b16001Path, c16001Path, b16002Path, pumaRelPath);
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
        splitMethod: m.directInC16001 ? "direct" : "puma_share_split",
      },
    ]),
  );

  // Keep the county fallback block written by build-counties.ts (A-014) when re-running the tract build.
  const metaPath = path.join(root, "data", "census", "meta.json");
  const prev = fs.existsSync(metaPath)
    ? (JSON.parse(fs.readFileSync(metaPath, "utf8")) as { counties?: { file?: string } })
    : null;
  const counties =
    prev?.counties?.file && fs.existsSync(path.join(root, "data", "census", prev.counties.file)) ? prev.counties : null;

  const meta = {
    dataVintage: DATA_VINTAGE,
    acsYear: ACS_YEAR,
    tableUsed: "C16001+B16001_puma_split",
    disaggregationNote:
      "ACS 2020-2024 5-year B16001 is published at PUMA level (795P200US) and above, not tract or county level. Tract C16001 broad groups are split using exact 2020 Tract-to-PUMA B16001 shares (finer than county level in NYC).",
    sources: {
      b16001: B16001_DAT_URL,
      c16001: C16001_DAT_URL,
      b16002: B16002_DAT_URL,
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
    countyFallback: counties !== null,
    ...(counties ? { counties } : {}),
    languageCodes,
    builtAt: new Date().toISOString(),
  };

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
