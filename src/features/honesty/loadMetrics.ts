import "server-only";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { HarnessMetricsSchema, type HarnessMetrics } from "@/contracts";

export const METRICS_PATH = path.join(process.cwd(), "data", "metrics", "verification-metrics.json");

/**
 * Reads the harness output (B-009). Missing, unreadable or invalid → null, which the UI shows as
 * "Not measured yet". Never falls back to the fixture, so placeholder numbers cannot reach a page.
 */
export function loadMetrics(file = METRICS_PATH): { metrics: HarnessMetrics | null; problem: string | null } {
  if (!fs.existsSync(file)) return { metrics: null, problem: null };
  try {
    const parsed = HarnessMetricsSchema.safeParse(JSON.parse(fs.readFileSync(file, "utf8")));
    if (!parsed.success) return { metrics: null, problem: "The metrics file did not match the expected format, so it is not shown." };
    return { metrics: parsed.data, problem: null };
  } catch {
    return { metrics: null, problem: "The metrics file could not be read, so it is not shown." };
  }
}

/** Reads a content/ file as text; missing → null (the page says what is missing instead of inventing copy). */
export function readContent(rel: string): string | null {
  const file = path.join(process.cwd(), "content", rel);
  try {
    return fs.readFileSync(file, "utf8");
  } catch {
    return null;
  }
}

const CaseRowSchema = z.object({
  id: z.string(),
  type: z.string(),
  applied: z.boolean(),
  status: z.string(),
  failedCheckIds: z.array(z.string()),
});
export type CaseRow = z.infer<typeof CaseRowSchema>;

/**
 * The per-case harness output (data/harness/cases-<lang>.json, written only by a live run). Used for the
 * false-alarm split on the Honesty Center. Missing or invalid → null (the split is then not shown).
 */
export function loadCases(code: string, dir = path.join(process.cwd(), "data", "harness")): CaseRow[] | null {
  if (!/^[a-z]{2,3}(-[A-Za-z0-9]+)?$/.test(code)) return null;
  const file = path.join(dir, `cases-${code}.json`);
  if (!fs.existsSync(file)) return null;
  try {
    const parsed = z.array(CaseRowSchema).safeParse(JSON.parse(fs.readFileSync(file, "utf8")));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
