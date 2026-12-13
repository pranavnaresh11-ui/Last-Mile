import type { AlertSummary } from "@/contracts";

export const DEMO_ALERT_ID = "demo-ida-nyc-2021";

export const SEVERITY_ORDER = ["Extreme", "Severe", "Moderate", "Minor", "Unknown"] as const;
export type Severity = (typeof SEVERITY_ORDER)[number];

/** Lower rank = more severe. Anything unrecognized ranks as Unknown. */
export function severityRank(severity: string): number {
  const i = SEVERITY_ORDER.indexOf(severity as Severity);
  return i === -1 ? SEVERITY_ORDER.length - 1 : i;
}

export interface AlertFilters {
  /** "Phone-alert types only": alerts that map to one of the FCC's 18 WEA template types. */
  weaOnly: boolean;
  /** Show alerts at this severity or worse; "any" shows everything. */
  minSeverity: Severity | "any";
  /** Only alerts with a Census impact estimate available (tract or county). */
  hasImpact: boolean;
}

export const DEFAULT_FILTERS: AlertFilters = { weaOnly: true, minSeverity: "any", hasImpact: false };

export function isWeaType(a: AlertSummary): boolean {
  return a.alertTypeKey !== null;
}

export function filterAlerts(alerts: AlertSummary[], f: AlertFilters): AlertSummary[] {
  return alerts.filter((a) => {
    if (a.id === DEMO_ALERT_ID) return false; // pinned separately above the list
    if (f.weaOnly && !isWeaType(a)) return false;
    if (f.minSeverity !== "any" && severityRank(a.severity) > severityRank(f.minSeverity)) return false;
    if (f.hasImpact && a.impactAvailable === "none") return false;
    return true;
  });
}

/** Relative time like "in 2 h 5 min" or "3 h ago". */
export function relativeTime(iso: string | null, now: Date): string | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return null;
  const diffMin = Math.round((t - now.getTime()) / 60_000);
  const abs = Math.abs(diffMin);
  let span: string;
  if (abs < 1) span = "less than a minute";
  else if (abs < 60) span = `${abs} min`;
  else if (abs < 48 * 60) {
    const h = Math.floor(abs / 60);
    const m = abs % 60;
    span = m ? `${h} h ${m} min` : `${h} h`;
  } else span = `${Math.round(abs / (24 * 60))} days`;
  return diffMin >= 0 ? `in ${span}` : `${span} ago`;
}

const ABS_FMT = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "America/New_York",
  timeZoneName: "short",
});

export function absoluteTime(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isFinite(d.getTime()) ? ABS_FMT.format(d) : null;
}
