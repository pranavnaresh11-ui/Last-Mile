import type { HarnessMetrics, LanguageInfo, LanguageMetrics, SupportLevel } from "@/contracts";

export interface BadgeCondition {
  id: string;
  label: string;
  met: boolean;
}

export interface SupportBadge {
  level: SupportLevel;
  /** true when a real (non-placeholder) harness run exists for this language */
  measured: boolean;
  /** conditions for "tested" (spec 15.6), listed in the tooltip */
  conditions: BadgeCondition[];
}

type InfoCounts = Pick<LanguageInfo, "negationMarkers" | "glossary">;

/** Real measurements only: placeholder metrics never count (same rule as the Honesty Center). */
export function languageMetricsFor(m: HarnessMetrics | null, code: string): LanguageMetrics | null {
  if (!m || m.placeholder) return null;
  return m.languages.find((l) => l.languageCode === code) ?? null;
}

/** Spec 15.6, exactly. `info` is null when no language config exists in content/languages. */
export function supportBadge(info: InfoCounts | null, metrics: LanguageMetrics | null): SupportBadge {
  const n = metrics?.corrupted.overall.fullGate.n ?? 0;
  const cleanN = metrics?.clean.n ?? 0;
  const glossarySourced = info?.glossary.sourced ?? 0;
  const conditions: BadgeCondition[] = [
    {
      id: "answer_key",
      label: "Answer key is human (official FCC or human-reviewed)",
      met: metrics !== null && (metrics.answerKey === "fcc_human" || metrics.answerKey === "human_reviewed"),
    },
    { id: "corrupted_n", label: `At least 40 seeded errors tested (${n})`, met: n >= 40 },
    { id: "clean_n", label: `At least 10 clean texts tested (${cleanN})`, met: cleanN >= 10 },
    { id: "negation", label: `At least 1 sourced "do not" word (${info?.negationMarkers.sourced ?? 0})`, met: (info?.negationMarkers.sourced ?? 0) >= 1 },
    { id: "glossary", label: `At least 10 sourced glossary entries (${glossarySourced})`, met: glossarySourced >= 10 },
  ];
  let level: SupportLevel = "untested";
  if (info !== null && conditions.every((c) => c.met)) level = "tested";
  else if (info !== null && (n >= 10 || glossarySourced >= 5)) level = "partly_tested";
  return { level, measured: metrics !== null && n > 0, conditions };
}

export const SUPPORT_LABEL: Record<SupportLevel, string> = {
  tested: "Tested",
  partly_tested: "Partly tested",
  untested: "Untested",
};

/** One-line tooltip text: level meaning, whether the test lab ran, then every condition with met/not met. */
export function badgeTooltip(b: SupportBadge): string {
  const head = b.measured ? "Measured by the test lab." : "Not yet measured by the test lab.";
  return [head, ...b.conditions.map((c) => `${c.met ? "Met" : "Not met"}: ${c.label}`)].join("\n");
}
