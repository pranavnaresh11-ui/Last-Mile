import type { AlertSummary, Estimate, GapSummary, ImpactResult } from "@/contracts";
import { languageFlag, type LanguageFlag } from "@/features/alert/labels";
import { DEMO_ALERT_ID, isWeaType, severityRank } from "@/features/alerts/filter";

/** Pure selectors over real API responses. No numbers are made here: they only pick, order and count. */

const sentMs = (a: AlertSummary) => {
  const t = new Date(a.sent).getTime();
  return Number.isFinite(t) ? t : 0;
};

/** Live alerts only (the replay is pinned separately). */
export function liveAlerts(alerts: AlertSummary[]): AlertSummary[] {
  return alerts.filter((a) => a.id !== DEMO_ALERT_ID);
}

/** The warnings to look at first: phone-alert types, then the most severe, then the newest. */
export function topWarnings(alerts: AlertSummary[], n = 5): AlertSummary[] {
  return liveAlerts(alerts)
    .sort((a, b) => Number(isWeaType(b)) - Number(isWeaType(a)) || severityRank(a.severity) - severityRank(b.severity) || sentMs(b) - sentMs(a))
    .slice(0, n);
}

/** The newest messages on the feed, one per alert id. */
export function recentWarnings(alerts: AlertSummary[], n = 6): AlertSummary[] {
  return liveAlerts(alerts)
    .sort((a, b) => sentMs(b) - sentMs(a))
    .slice(0, n);
}

export interface FeedCounts {
  total: number;
  /** Alerts of one of the FCC's phone-alert template types. */
  phoneAlertTypes: number;
  severeOrWorse: number;
}

export function feedCounts(alerts: AlertSummary[]): FeedCounts {
  const live = liveAlerts(alerts);
  return {
    total: live.length,
    phoneAlertTypes: live.filter(isWeaType).length,
    severeOrWorse: live.filter((a) => severityRank(a.severity) <= 1).length,
  };
}

/** What an NWS message type means in a sentence. */
export const MESSAGE_VERB: Record<AlertSummary["messageType"], string> = {
  Alert: "issued",
  Update: "updated",
  Cancel: "cancelled",
};

export interface GapRow {
  code: string;
  name: string;
  estimate: Estimate;
  flag: LanguageFlag;
  /** Bar length: this estimate as a share of the largest one listed. */
  share: number;
  supportedByLastMile: boolean;
  isGroup: boolean;
}

export interface Gaps {
  rows: GapRow[];
  /** Languages and Census language groups in the area that phone alerts do not carry. */
  notCarried: number;
  /** Of those, how many have no FCC template either. */
  noTemplate: number;
}

/**
 * The largest language communities phone alerts do not carry, from the impact estimate.
 * `pinned` codes (languages that have a replay draft) are always listed, after the top `n`.
 */
export function communicationGaps(impact: Pick<ImpactResult, "languages">, pinned: string[] = [], n = 5): Gaps {
  const open = impact.languages.filter((l) => !l.coveredByCurrentPhoneAlerts);
  const top = open.slice(0, n);
  const extra = open.filter((l) => pinned.includes(l.code) && !top.includes(l));
  const listed = [...top, ...extra];
  const max = Math.max(1, ...listed.map((l) => l.estimate.estimate));
  return {
    rows: listed.map((l) => ({
      code: l.code,
      name: l.name,
      estimate: l.estimate,
      flag: languageFlag(l),
      share: l.estimate.estimate / max,
      supportedByLastMile: l.supportedByLastMile,
      isGroup: l.isGroup,
    })),
    notCarried: open.length,
    noTemplate: open.filter((l) => !l.fccTemplateLanguage).length,
  };
}

/** A gap summary is shown only when the server really computed one (the early stub said so in its note). */
export function realGapSummary(gap: GapSummary | undefined): GapSummary | null {
  if (!gap || (gap.note ?? "").startsWith("STUB")) return null;
  return gap;
}
