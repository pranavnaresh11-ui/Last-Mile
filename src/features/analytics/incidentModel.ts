// Incident analytics view model. Pure. Inputs are real API responses only: the live NWS feed (/api/alerts),
// the Hurricane Ida replay's impact estimate (/api/impact) and its precomputed drafts as served by /api/compose.
import type { AlertSummary, CheckResult, ComposeResult, Format, GateStatus, ImpactResult, LanguageEstimate } from "@/contracts";

export const FORMAT_LABEL: Record<Format, string> = {
  wea360: "Phone alert 360",
  wea90: "Phone alert 90",
  sms: "Text message",
  radio: "Radio script",
  flyer: "Flyer",
};

/** Formats the replay has precomputed drafts for (the flyer is built from the 360 text, it has no own draft). */
export const REPLAY_FORMATS: Format[] = ["wea360", "wea90", "sms", "radio"];

export interface HazardRow {
  event: string;
  count: number;
  /** How many of them carry an emergency tag (Flash Flood Emergency, Tornado Emergency). */
  emergencies: number;
  /** How many have a tract or county impact estimate available. */
  withImpact: number;
}

export type SeverityFilter = "all" | "Extreme" | "Severe" | "Moderate" | "Minor";

export function filterAlerts(alerts: AlertSummary[], severity: SeverityFilter): AlertSummary[] {
  return severity === "all" ? alerts : alerts.filter((a) => a.severity === severity);
}

/** Active alerts grouped by NWS event name, most frequent first (ties by name so the order is stable). */
export function hazardRows(alerts: AlertSummary[]): HazardRow[] {
  const map = new Map<string, HazardRow>();
  for (const a of alerts) {
    const row = map.get(a.event) ?? { event: a.event, count: 0, emergencies: 0, withImpact: 0 };
    row.count += 1;
    if (a.isEmergencyTag) row.emergencies += 1;
    if (a.impactAvailable !== "none") row.withImpact += 1;
    map.set(a.event, row);
  }
  return [...map.values()].sort((a, b) => b.count - a.count || a.event.localeCompare(b.event));
}

export function severityCounts(alerts: AlertSummary[]): Record<SeverityFilter, number> {
  const out: Record<SeverityFilter, number> = { all: alerts.length, Extreme: 0, Severe: 0, Moderate: 0, Minor: 0 };
  for (const a of alerts) if (a.severity in out && a.severity !== "all") out[a.severity as Exclude<SeverityFilter, "all">] += 1;
  return out;
}

const ENUM_WORDS: Record<string, string> = {
  higher_lower: "higher ground",
  do_not_travel_or_drive: "'do not travel or drive'",
  move_higher_ground: "'move to higher ground'",
  hazard_flash_flood: "the flash flood hazard",
  emergency_level: "the emergency level",
  expiry_time: "the expiry time",
  leave_area: "'leave the area'",
  turn_around: "'turn around'",
  do_not_travel: "'do not travel'",
  flash_flood: "flash flood",
};

/** Replaces raw keys such as higher_lower in a check's reason with words a reader can follow. */
export function plainReason(reason: string): string {
  return reason.replace(/\b[a-z]+(?:_[a-z]+)+\b/g, (key) => ENUM_WORDS[key] ?? `'${key.replace(/_/g, " ")}'`);
}

export interface ReplayCell {
  languageCode: string;
  format: Format;
  status: GateStatus;
  /** Characters (or the format's own unit) as the server counted them. */
  measured: number | null;
  limit: number | null;
  attempts: number;
  failed: { id: string; label: string; reason: string }[];
  /** Checks that were supposed to run but could not: never counted as a pass. */
  couldNotRun: number;
  verifier: string | null;
  generator: string | null;
  checkedAt: string;
  /** True only with a server-signed token: the one condition for showing "Passed automated checks". */
  hasToken: boolean;
}

const notRun = (c: CheckResult) => c.status === "skip" && (c.layer === "model" ? !/not requested/i.test(c.reason) : /could not run|unavailable/i.test(c.reason));

export function replayCell(languageCode: string, format: Format, r: ComposeResult): ReplayCell {
  const g = r.final;
  const limit = g.checks.find((c) => c.id === "char_limit")?.detail as { measured?: unknown; limit?: unknown } | undefined;
  return {
    languageCode,
    format,
    // A pass without a token is not a pass (AGENTS.md 7.2 and 7.4): it is shown as needing human review.
    status: r.status === "passed_automated" && !g.token ? "needs_human" : r.status,
    measured: typeof limit?.measured === "number" ? limit.measured : null,
    limit: typeof limit?.limit === "number" ? limit.limit : null,
    attempts: r.attempts.length,
    failed: g.checks.filter((c) => c.status === "fail").map((c) => ({ id: c.id, label: c.label, reason: plainReason(c.reason) })),
    couldNotRun: g.checks.filter(notRun).length,
    verifier: g.modelIds.verifier,
    generator: g.modelIds.generator,
    checkedAt: g.checkedAt,
    hasToken: Boolean(g.token),
  };
}

export interface ReplayTotals {
  drafts: number;
  passed: number;
  needsHuman: number;
  failed: number;
}

export function replayTotals(cells: ReplayCell[]): ReplayTotals {
  return {
    drafts: cells.length,
    passed: cells.filter((c) => c.status === "passed_automated").length,
    needsHuman: cells.filter((c) => c.status === "needs_human").length,
    failed: cells.filter((c) => c.status === "failed").length,
  };
}

/** "Vietnamese: passed at Phone alert, 360 and Radio script; blocked at …". Built only from the served results. */
export function replayStory(cells: ReplayCell[], languageName: (code: string) => string): { languageCode: string; name: string; passed: Format[]; blocked: Format[]; review: Format[]; firstReason: string | null }[] {
  const codes = [...new Set(cells.map((c) => c.languageCode))];
  return codes.map((code) => {
    const mine = cells.filter((c) => c.languageCode === code);
    const blocked = mine.filter((c) => c.status === "failed");
    return {
      languageCode: code,
      name: languageName(code),
      passed: mine.filter((c) => c.status === "passed_automated").map((c) => c.format),
      blocked: blocked.map((c) => c.format),
      review: mine.filter((c) => c.status === "needs_human").map((c) => c.format),
      firstReason: blocked[0]?.failed[0]?.reason ?? null,
    };
  });
}

export interface NeedRow {
  code: string;
  name: string;
  estimate: LanguageEstimate["estimate"];
  /** Share of the largest estimate in the list, for the bar length (0 to 1). */
  share: number;
  fccTemplate: boolean;
  phoneAlerts: boolean;
  supported: boolean;
}

/** Largest language-access estimates inside the replay's warning area. Census catch-all groups are kept and named as such. */
export function needRows(impact: ImpactResult | undefined, top: number): NeedRow[] {
  if (!impact) return [];
  const rows = impact.languages.slice(0, top);
  const max = Math.max(1, ...rows.map((l) => l.estimate.estimate));
  return rows.map((l) => ({
    code: l.code,
    name: l.name,
    estimate: l.estimate,
    share: l.estimate.estimate / max,
    fccTemplate: l.fccTemplateLanguage,
    phoneAlerts: l.coveredByCurrentPhoneAlerts,
    supported: l.supportedByLastMile,
  }));
}
