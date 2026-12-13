import { z } from "zod";
import { GateStatusSchema } from "@/contracts";

/**
 * One row of data/harness/cases-<lang>.json as the B-009 runner writes it (RanCase in
 * src/core/harness/runner.ts). Only the fields the coverage matrix and the scoreboard read.
 * Pure: no fs. The server loader lives in loadHarness.ts.
 */
export const HarnessCaseRowSchema = z.object({
  id: z.string(),
  type: z.string(),
  applied: z.boolean(),
  status: GateStatusSchema,
  rulesOnlyStatus: GateStatusSchema,
  alertTypeKey: z.string(),
  text: z.string().optional(),
  failedCheckIds: z.array(z.string()).optional(),
});
export type HarnessCaseRow = z.infer<typeof HarnessCaseRowSchema>;

/** What a read returns: the file text, "missing" (no file), or "unreadable". */
export type FileText = string | "missing" | "unreadable";

/** Parses a cases file. Missing, unreadable or the wrong shape → null (never a guessed list). */
export function parseHarnessCases(text: FileText): HarnessCaseRow[] | null {
  if (text === "missing" || text === "unreadable") return null;
  try {
    const parsed = z.array(HarnessCaseRowSchema).safeParse(JSON.parse(text));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** File names the loader accepts: cases-<code>.json with a plain language code (nothing that could leave the folder). */
export function caseFileCode(fileName: string): string | null {
  const m = /^cases-([a-z]{2,3}(?:-[A-Za-z0-9]+)?)\.json$/.exec(fileName);
  return m ? m[1]! : null;
}

/** Cases that count toward n: clean cases and corruptions that were actually applied. */
export function countedCases(rows: HarnessCaseRow[]): HarnessCaseRow[] {
  return rows.filter((r) => r.applied);
}
