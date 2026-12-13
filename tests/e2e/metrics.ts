import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

type Rate = { k: number; n: number };
type Lang = { languageCode: string; corrupted: { overall: { fullGate: Rate } } };

/**
 * The measured catch counts in the committed metrics file (data/metrics/verification-metrics.json), which is
 * the same file the server reads. Empty when the file is absent, is the placeholder fixture, or has no cases:
 * the pages must then say "Not measured yet". Tests compare the page against this instead of hard-coding
 * either state, so they hold before and after a live harness run.
 */
export function measuredCatches(): { code: string; k: number; n: number }[] {
  const file = join(process.cwd(), "data", "metrics", "verification-metrics.json");
  if (!existsSync(file)) return [];
  try {
    const m = JSON.parse(readFileSync(file, "utf8")) as { placeholder?: boolean; languages?: Lang[] };
    if (m.placeholder) return [];
    return (m.languages ?? [])
      .map((l) => ({ code: l.languageCode, ...l.corrupted.overall.fullGate }))
      .filter((l) => l.n > 0)
      .map(({ code, k, n }) => ({ code, k, n }));
  } catch {
    return [];
  }
}
