import "server-only";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { HarnessMetricsSchema, type HarnessMetrics } from "@/contracts";

// Every fs path below starts with a literal folder (path.join(process.cwd(), "data", ...) or "content"), so
// Turbopack traces only those files instead of the whole project. No variable dir/path parameters here:
// tests exercise the pure parse* functions instead.

/** What a read returns: the file text, "missing" (no file), or "unreadable" (it exists but could not be read). */
export type FileText = string | "missing" | "unreadable";

type MetricsResult = { metrics: HarnessMetrics | null; problem: string | null };

/**
 * Turns the metrics file text into metrics (B-009). Missing, unreadable or invalid → null, which the UI
 * shows as "Not measured yet". Never falls back to the fixture, so placeholder numbers cannot reach a page.
 */
export function parseMetrics(text: FileText): MetricsResult {
  if (text === "missing") return { metrics: null, problem: null };
  const unreadable = { metrics: null, problem: "The metrics file could not be read, so it is not shown." };
  if (text === "unreadable") return unreadable;
  try {
    const parsed = HarnessMetricsSchema.safeParse(JSON.parse(text));
    if (!parsed.success) return { metrics: null, problem: "The metrics file did not match the expected format, so it is not shown." };
    return { metrics: parsed.data, problem: null };
  } catch {
    return unreadable;
  }
}

/** Reads data/metrics/verification-metrics.json (the harness output). */
export function loadMetrics(): MetricsResult {
  const file = path.join(process.cwd(), "data", "metrics", "verification-metrics.json");
  if (!fs.existsSync(file)) return parseMetrics("missing");
  let text: string;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch {
    return parseMetrics("unreadable");
  }
  return parseMetrics(text);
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
  // Written by the harness runner (RanCase). Optional so an older cases file still loads.
  text: z.string().optional(),
  rulesOnlyStatus: z.string().optional(),
  description: z.string().optional(),
  alertTypeKey: z.string().optional(),
  note: z.string().optional(),
});
export type CaseRow = z.infer<typeof CaseRowSchema>;

/** Parses per-case harness rows; missing, unreadable or invalid → null (the split is then not shown). */
export function parseCases(text: FileText): CaseRow[] | null {
  if (text === "missing" || text === "unreadable") return null;
  try {
    const parsed = z.array(CaseRowSchema).safeParse(JSON.parse(text));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** Language codes allowed in the cases file name (blocks anything that could leave data/harness). */
export function isCaseCode(code: string): boolean {
  return /^[a-z]{2,3}(-[A-Za-z0-9]+)?$/.test(code);
}

/**
 * The per-case harness output (data/harness/cases-<lang>.json, written only by a live run). Used for the
 * false-alarm split on the Honesty Center.
 */
export function loadCases(code: string): CaseRow[] | null {
  if (!isCaseCode(code)) return null;
  const file = path.join(process.cwd(), "data", "harness", `cases-${code}.json`);
  if (!fs.existsSync(file)) return null;
  try {
    return parseCases(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}
