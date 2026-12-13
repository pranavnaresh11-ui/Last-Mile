import type { Estimate } from "@/contracts";

const fmt = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

export const SMALL_COUNT = 100;

export function formatCount(n: number): string {
  return fmt.format(Math.round(n));
}

/**
 * A Census-style estimate. Counts under 100 are shown only as a range,
 * because the point estimate is not meaningful at that size (BUILD_SPEC 9 step 8).
 */
export function estimateLabel(e: Estimate): string {
  const low = formatCount(e.low);
  const high = formatCount(e.high);
  if (e.estimate < SMALL_COUNT) return `between ${low} and ${high}`;
  return `≈ ${formatCount(e.estimate)} (range ${low} to ${high})`;
}

export function EstimateText({ value, className }: { value: Estimate; className?: string }) {
  return <span className={`tabular ${className ?? ""}`}>{estimateLabel(value)}</span>;
}
