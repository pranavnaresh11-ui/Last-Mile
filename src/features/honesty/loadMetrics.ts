import "server-only";
import fs from "node:fs";
import path from "node:path";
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
