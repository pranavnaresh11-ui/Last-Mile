import { absoluteTime } from "@/features/alerts/filter";
import type { OverlapItemView } from "./schema";

export function overlapHeading(confirmed: number): string {
  if (confirmed === 0) return "No other alerts overlap this area";
  return `Overlaps with ${confirmed} other alert${confirmed === 1 ? "" : "s"}`;
}

const fmtKm2 = (n: number) => (n >= 100 ? Math.round(n).toLocaleString("en-US") : n.toFixed(1));

/** How the overlap was found, in plain words. Numbers are computed, never rounded up. */
export function overlapHow(item: Pick<OverlapItemView, "method" | "overlapKm2" | "shareOfThis" | "sharedCodes">): string {
  switch (item.method) {
    case "polygon": {
      const km2 = item.overlapKm2 ?? 0;
      const share = item.shareOfThis === null ? "" : ` (${Math.floor(item.shareOfThis * 1000) / 10}% of this alert's area)`;
      return `Shared area about ${fmtKm2(km2)} km²${share}, from the two alert shapes.`;
    }
    case "shared_zone":
      return `Both alerts list the same NWS zone or county code${item.sharedCodes.length === 1 ? "" : "s"}: ${item.sharedCodes.join(", ")}.`;
    case "same_county":
      return `Both alerts include county ${item.sharedCodes.join(", ")} (FIPS). Their exact areas were not compared, so they may not touch.`;
  }
}

export function timeWindow(start: string | null, end: string | null): string {
  const s = absoluteTime(start) ?? "start not given";
  const e = absoluteTime(end) ?? "no end time given";
  return `${s} to ${e}`;
}

export const severityLine = (a: { severity: string; urgency: string; certainty: string; origin: string }) =>
  a.origin === "archive" ? "Not in this record" : `${a.severity} / ${a.urgency} / ${a.certainty}`;
