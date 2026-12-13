/**
 * How sure the Census is about one unit's estimate (tract uncertainty map).
 *
 * ACS margins of error are published at the 90% confidence level, so the standard error is MOE / 1.645
 * (Census Bureau, "Understanding and Using American Community Survey Data", 2020, chapter 7).
 * The coefficient of variation (CV) is standard error / estimate.
 *
 * The 12% and 40% cut points are a common rule of thumb for ACS reliability (used by Esri's ACS layers and
 * many state data centers). They are a convention, not a Census Bureau standard, and the legend says so.
 */
import { SMALL_COUNT } from "@/components/common/EstimateText";

export const Z90 = 1.645;
export const CV_HIGH_MAX = 0.12;
export const CV_MEDIUM_MAX = 0.4;

export type Reliability = "high" | "medium" | "low" | "tiny";

/** CV from a 90% MOE. Null when the estimate is zero (no CV exists). */
export function coefficientOfVariation(estimate: number, moe: number): number | null {
  if (!(estimate > 0)) return null;
  return Math.max(0, moe) / Z90 / estimate;
}

/**
 * Bucket an estimate. "tiny" = under the app's small-count rule (100 people, the same rule that turns
 * counts into ranges elsewhere): too small to judge, treat as unreliable whatever its CV.
 */
export function reliabilityOf(estimate: number, moe: number): Reliability {
  const cv = coefficientOfVariation(estimate, moe);
  if (cv === null || estimate < SMALL_COUNT) return "tiny";
  if (cv < CV_HIGH_MAX) return "high";
  if (cv <= CV_MEDIUM_MAX) return "medium";
  return "low";
}

/** Colors: a light-to-dark ramp where darker = less sure, plus a neutral grey for tiny estimates. */
export const RELIABILITY_STYLE: Record<Reliability, { color: string; label: string; short: string }> = {
  high: { color: "#d6e6ff", label: "More sure (CV under 12%)", short: "more sure" },
  medium: { color: "#f5b94a", label: "Less sure (CV 12% to 40%)", short: "less sure" },
  low: { color: "#d9480f", label: "Unreliable (CV over 40%)", short: "unreliable" },
  tiny: { color: "#6b7280", label: "Unreliable: tiny estimate (under 100 people)", short: "unreliable (tiny estimate)" },
};

export const RELIABILITY_ORDER: Reliability[] = ["high", "medium", "low", "tiny"];

export function reliabilityLegend(): { color: string; label: string }[] {
  return RELIABILITY_ORDER.map((r) => ({ color: RELIABILITY_STYLE[r].color, label: RELIABILITY_STYLE[r].label }));
}

/** MapLibre "match" expression on the `reliability` property the uncertainty overlay adds to each unit. */
export function reliabilityExpression(): unknown[] {
  const expr: unknown[] = ["match", ["coalesce", ["get", "reliability"], "none"]];
  for (const r of RELIABILITY_ORDER) expr.push(r, RELIABILITY_STYLE[r].color);
  expr.push("rgba(0,0,0,0)");
  return expr;
}

export function formatCv(cv: number | null): string {
  if (cv === null) return "not defined (estimate is zero)";
  if (cv >= 10) return "over 1000%";
  return `${Math.round(cv * 100)}%`;
}

export interface UnitUncertainty {
  geoid: string;
  /** People 5+ who speak English less than "very well" (ACS lepAll): estimate and 90% MOE. */
  lepAll: [number, number];
  cv: number | null;
  reliability: Reliability;
}

/** Count units per bucket, in legend order. */
export function reliabilityCounts(units: { reliability: Reliability }[]): Record<Reliability, number> {
  const out: Record<Reliability, number> = { high: 0, medium: 0, low: 0, tiny: 0 };
  for (const u of units) out[u.reliability] += 1;
  return out;
}

/** Merge uncertainty into map features (by geoid) so the map can color them. Features without a match are left as is. */
export function withUncertainty<F extends { properties: Record<string, unknown> }>(
  features: F[],
  byGeoid: ReadonlyMap<string, UnitUncertainty>,
): F[] {
  return features.map((f) => {
    const u = byGeoid.get(String(f.properties.geoid ?? ""));
    if (!u) return f;
    return {
      ...f,
      properties: {
        ...f.properties,
        reliability: u.reliability,
        cv: u.cv,
        lepAllEstimate: u.lepAll[0],
        lepAllMoe: u.lepAll[1],
      },
    };
  });
}
