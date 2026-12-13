/**
 * Summing ACS cells (pure, used by scripts/census/age-disability.ts and tested in tests/ui/impact-depth.test.ts).
 *
 * Census guidance for the MOE of a sum of estimates is the root sum of squares of the MOEs. When several of the
 * summed estimates are zero, only the largest MOE among the zero estimates is included
 * (Census Bureau, "Understanding and Using American Community Survey Data", 2020, chapter 8).
 */
export type EstMoe = [number, number];

export function sumEstMoe(cells: EstMoe[]): EstMoe {
  let est = 0;
  let sq = 0;
  let zeroMoeMax = 0;
  for (const [e, m] of cells) {
    const moe = Math.max(0, m);
    if (e > 0) {
      est += e;
      sq += moe * moe;
    } else {
      zeroMoeMax = Math.max(zeroMoeMax, moe);
    }
  }
  sq += zeroMoeMax * zeroMoeMax;
  return [est, Math.round(Math.sqrt(sq) * 10) / 10];
}

/** B01001 (Sex by Age) estimate lines for people 65 and over: male 020-025, female 044-049 (ACS 2024 table shells). */
export const B01001_AGE65_LINES = ["020", "021", "022", "023", "024", "025", "044", "045", "046", "047", "048", "049"] as const;

/** B18101 (Sex by Age by Disability Status) "With a disability" lines, every age group, both sexes. */
export const B18101_DISABILITY_LINES = ["004", "007", "010", "013", "016", "019", "023", "026", "029", "032", "035", "038"] as const;

/** B18101 "With a disability" lines for ages 65 to 74 and 75 and over, both sexes. */
export const B18101_DISABILITY65_LINES = ["016", "019", "035", "038"] as const;

/** Per-tract record stored in data/census/age-disability-ny.json. */
export interface AgeDisabilityRecord {
  /** B01001_001 total population. */
  pop: EstMoe;
  /** People 65 and over (sum of B01001 lines). */
  age65: EstMoe;
  /** B18101_001 civilian noninstitutionalized population (the disability universe). */
  cni: EstMoe;
  /** People with a disability (sum of B18101 lines). */
  dis: EstMoe;
  /** People 65 and over with a disability. */
  dis65: EstMoe;
}

/** Build one tract's record from summary-file columns (e.g. "B01001_E020", "B01001_M020"). Missing columns read as 0. */
export function recordFromColumns(b01001: Record<string, number>, b18101: Record<string, number>): AgeDisabilityRecord {
  const cell = (rec: Record<string, number>, table: string, line: string): EstMoe => [
    rec[`${table}_E${line}`] ?? 0,
    rec[`${table}_M${line}`] ?? 0,
  ];
  return {
    pop: cell(b01001, "B01001", "001"),
    age65: sumEstMoe(B01001_AGE65_LINES.map((l) => cell(b01001, "B01001", l))),
    cni: cell(b18101, "B18101", "001"),
    dis: sumEstMoe(B18101_DISABILITY_LINES.map((l) => cell(b18101, "B18101", l))),
    dis65: sumEstMoe(B18101_DISABILITY65_LINES.map((l) => cell(b18101, "B18101", l))),
  };
}

export function datColumns(table: "B01001" | "B18101", lines: readonly string[]): string[] {
  return ["001", ...lines].flatMap((l) => [`${table}_E${l}`, `${table}_M${l}`]);
}
