import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { ImpactResultSchema } from "@/contracts";
import { aggregateHits, HOUSEHOLDS_NOTE, type Intersected } from "@/core/geo/impact";
import type { TractFeature } from "@/core/geo/types";
import { b16002Cols, computeHh, parseDatFiltered } from "../../scripts/census/lib";

const { POST: postImpact } = await import("@/app/api/impact/route");

// Real ACS 2020-2024 5-year B16002 rows (acsdt5y2024-b16002.dat). Values after the GEO_ID are E001 M001 E002 M002 ... E038 M038.
const TRACT_ROW =
  "1400000US36081000101|2381|374|1282|247|283|170|49|57|234|161|48|63|0|14|48|63|15|28|0|14|15|28|23|36|0|14|23|36|153|97|45|57|108|87|261|340|0|14|261|340|259|179|1|3|258|179|0|14|0|14|0|14|17|27|0|14|17|27|40|45|0|14|40|45|0|14|0|14|0|14|0|14|0|14|0|14";

function writeDat(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "b16002-"));
  const file = path.join(dir, "b16002.dat");
  const header = ["GEO_ID"];
  for (let n = 1; n <= 38; n++) header.push(`B16002_E${String(n).padStart(3, "0")}`, `B16002_M${String(n).padStart(3, "0")}`);
  fs.writeFileSync(file, [header.join("|"), TRACT_ROW].join("\n") + "\n");
  return file;
}

describe("B16002 parser (A-015)", () => {
  it("reads total and sums the 12 limited-English-speaking-household lines of a real tract row", async () => {
    const { rows } = await parseDatFiltered(writeDat(), "1400000US36", b16002Cols());
    const rec = rows.get("36081000101");
    expect(rec).toBeDefined();
    expect(rec!["B16002_E001"]).toBe(2381);
    const hh = computeHh(rec)!;
    expect(hh.total).toEqual([2381, 374]);
    // Limited lines in this row: 004=49, 016=45, 022=1, every other limited line 0.
    expect(hh.limited[0]).toBe(95);
    // MOE = sqrt(sum of squared MOEs): 57, 14x9 zero lines, 57 (016), 3 (022), plus 14s.
    const moes = [57, 14, 14, 14, 57, 14, 3, 14, 14, 14, 14, 14];
    expect(hh.limited[1]).toBeCloseTo(Math.sqrt(moes.reduce((a, m) => a + m * m, 0)), 2);
    expect(hh.limited[0]).toBeLessThanOrEqual(hh.total[0]);
  });

  it("returns undefined when a unit has no B16002 row", () => {
    expect(computeHh(undefined)).toBeUndefined();
  });
});

describe("households in impact results (A-015)", () => {
  it("fills households for the demo polygon with the exact note", async () => {
    const res = await postImpact(
      new NextRequest("http://localhost:3000/api/impact", {
        method: "POST",
        body: JSON.stringify({ alertId: "demo-ida-nyc-2021", mode: "demo" }),
        headers: { "content-type": "application/json" },
      }),
    );
    expect(res.status).toBe(200);
    const result = ImpactResultSchema.parse(await res.json());
    const hh = result.households;
    expect(hh).not.toBeNull();
    expect(hh!.table).toBe("B16002");
    expect(hh!.limitedEnglishHouseholds.estimate).toBeGreaterThan(0);
    expect(hh!.totalHouseholds.estimate).toBeGreaterThan(0);
    expect(hh!.limitedEnglishHouseholds.moe).toBeGreaterThanOrEqual(0);
    expect(hh!.totalHouseholds.moe).toBeGreaterThanOrEqual(0);
    expect(hh!.limitedEnglishHouseholds.estimate).toBeLessThanOrEqual(hh!.totalHouseholds.estimate);
    expect(hh!.note).toBe(
      "Households where no one 14 or older speaks English 'very well' (Census term: limited English speaking household). Language groups are broad in this table.",
    );
    expect(hh!.note).toBe(HOUSEHOLDS_NOTE);
  });
});

describe("aggregateHits households", () => {
  const OPTS = {
    languageConfigs: new Set<string>(),
    level: "county" as const,
    dataVintage: "ACS 2020-2024 5-year",
    tableUsed: "C16001+B16001_puma_split" as const,
    mode: "demo" as const,
    languageInfo: {},
  };
  const unit = (hh: TractFeature["properties"]["hh"], pop: number): Intersected => ({
    unit: {
      type: "Feature",
      geometry: { type: "Polygon", coordinates: [] },
      properties: { geoid: "x", name: "x", areaM2: 100, pop5: [pop, 0], lepAll: [0, 0], lep: {}, hh },
    },
    fraction: 0.5,
    interAreaM2: 50,
    inter: {} as Intersected["inter"],
  });

  it("area-weights estimates and combines MOEs as root-sum-square", () => {
    const r = aggregateHits(
      [unit({ total: [100, 30], limited: [20, 10] }, 300), unit({ total: [200, 40], limited: [10, 10] }, 500)],
      100,
      OPTS,
    );
    expect(r.households!.totalHouseholds.estimate).toBe(150);
    expect(r.households!.totalHouseholds.moe).toBe(Math.round(Math.sqrt(15 ** 2 + 20 ** 2)));
    expect(r.households!.limitedEnglishHouseholds.estimate).toBe(15);
  });

  it("is null with a warning when a populated unit has no household row, but zero-population units are ignored", () => {
    const bad = aggregateHits([unit(undefined, 300)], 100, OPTS);
    expect(bad.households).toBeNull();
    expect(bad.warnings.some((w) => w.includes("B16002"))).toBe(true);
    const water = aggregateHits([unit({ total: [10, 2], limited: [1, 1] }, 5), unit(undefined, 0)], 100, OPTS);
    expect(water.households?.totalHouseholds.estimate).toBe(5);
  });
});
