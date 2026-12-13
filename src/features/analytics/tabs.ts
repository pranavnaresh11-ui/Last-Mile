export const ANALYTICS_TABS = ["lab", "incidents", "method"] as const;
export type AnalyticsTab = (typeof ANALYTICS_TABS)[number];

/** Reads ?tab= from the address. Anything unknown opens the lab. */
export function parseTab(value: string | string[] | undefined): AnalyticsTab {
  const v = Array.isArray(value) ? value[0] : value;
  return (ANALYTICS_TABS as readonly string[]).includes(v ?? "") ? (v as AnalyticsTab) : "lab";
}
