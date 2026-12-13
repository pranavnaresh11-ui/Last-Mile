import "server-only";
import { listLanguageInfos } from "@/core/languages";
import { languageMetricsFor, supportBadge, type SupportBadge } from "@/core/metrics";
import { loadMetrics } from "@/features/honesty/loadMetrics";

/**
 * Support badges (spec 15.6) for every language that has a config in content/languages, from the real
 * harness metrics file. Placeholder or missing metrics count as "not measured". Languages missing from
 * the map have no config and are "untested" (see badgeFor).
 */
export function loadSupportBadges(): Record<string, SupportBadge> {
  const { metrics } = loadMetrics();
  const out: Record<string, SupportBadge> = {};
  for (const info of listLanguageInfos()) out[info.code] = supportBadge(info, languageMetricsFor(metrics, info.code));
  return out;
}
