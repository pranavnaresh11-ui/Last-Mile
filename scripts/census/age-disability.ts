// Age and disability measures for New York tracts (planned item "Age and disability measures").
//
// Reads the keyless ACS table-based summary files (the same source as build.ts; api.census.gov now
// redirects keyless requests to a "missing key" page):
//   B01001 Sex by Age                              -> total population, people 65 and over
//   B18101 Sex by Age by Disability Status         -> civilian noninstitutionalized population, with a disability, 65+ with a disability
// Writes data/census/age-disability-ny.json keyed by tract GEOID. Counts only: no language cross-tabs.
//
// Usage: pnpm exec tsx scripts/census/age-disability.ts [--state 36]
import fs from "node:fs";
import path from "node:path";
import {
  B01001_AGE65_LINES,
  B18101_DISABILITY_LINES,
  datColumns,
  recordFromColumns,
  type AgeDisabilityRecord,
} from "@/features/impact-depth/acsSum";
import { ACS_YEAR, DATA_VINTAGE, downloadFile, parseDatFiltered } from "./lib";

const datUrl = (table: string) =>
  `https://www2.census.gov/programs-surveys/acs/summary_file/${ACS_YEAR}/table-based-SF/data/5YRData/acsdt5y${ACS_YEAR}-${table}.dat`;

async function main() {
  const args = process.argv.slice(2);
  const i = args.indexOf("--state");
  const state = i >= 0 && args[i + 1] ? args[i + 1]! : "36";
  if (!/^\d{2}$/.test(state)) throw new Error(`Bad state FIPS: ${state}`);

  const root = process.cwd();
  const rawDir = path.join(root, "data", "census", "raw");
  fs.mkdirSync(rawDir, { recursive: true });
  const b01001Path = path.join(rawDir, `acsdt5y${ACS_YEAR}-b01001.dat`);
  const b18101Path = path.join(rawDir, `acsdt5y${ACS_YEAR}-b18101.dat`);
  await downloadFile(datUrl("b01001"), b01001Path);
  await downloadFile(datUrl("b18101"), b18101Path);

  const prefix = `1400000US${state}`;
  const { rows: ageRows } = await parseDatFiltered(b01001Path, prefix, datColumns("B01001", B01001_AGE65_LINES));
  const { rows: disRows } = await parseDatFiltered(b18101Path, prefix, datColumns("B18101", B18101_DISABILITY_LINES));
  console.log(`State ${state}: ${ageRows.size} tracts in B01001, ${disRows.size} in B18101`);
  if (ageRows.size === 0) throw new Error("No tract rows found; check the state FIPS and the summary file.");

  const tracts: Record<string, AgeDisabilityRecord> = {};
  for (const geoid of [...ageRows.keys()].sort()) {
    const dis = disRows.get(geoid);
    if (!dis) continue;
    tracts[geoid] = recordFromColumns(ageRows.get(geoid)!, dis);
  }

  const out = {
    dataVintage: DATA_VINTAGE,
    acsYear: ACS_YEAR,
    state,
    level: "tract",
    builtAt: new Date().toISOString(),
    sources: { b01001: datUrl("b01001"), b18101: datUrl("b18101") },
    tables: {
      B01001: "Sex by Age (universe: total population)",
      B18101: "Sex by Age by Disability Status (universe: civilian noninstitutionalized population)",
    },
    method:
      "age65 = sum of B01001 lines 020-025 and 044-049. dis = sum of every B18101 'With a disability' line. dis65 = B18101 lines 016, 019, 035, 038. MOE of sums: root sum of squares, counting only the largest MOE among zero estimates (Census guidance). Values are [estimate, 90% margin of error].",
    tractCount: Object.keys(tracts).length,
    tracts,
  };
  const file = path.join(root, "data", "census", `age-disability-${state === "36" ? "ny" : state}.json`);
  fs.writeFileSync(file, JSON.stringify(out));
  console.log(`Wrote ${path.relative(root, file)} (${out.tractCount} tracts, ${(fs.statSync(file).size / 1024).toFixed(0)} KB)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
