import type { HarnessMetrics, LanguageMetrics, Rate } from "@/contracts";

/** "97.5%": one decimal, never rounded up past what was measured (same rule as the impact panel). */
export function pct(x: number | null): string | null {
  if (x === null || !Number.isFinite(x)) return null;
  return `${(Math.floor(x * 1000) / 10).toFixed(1)}%`;
}

/** "Caught 39 of 40 seeded errors (97.5%, 95% CI 87.1 to 99.5%)." Null when nothing was measured. */
export function rateSentence(verb: string, noun: string, r: Rate): string | null {
  if (r.n === 0 || r.rate === null) return null;
  const ci = r.ciLow !== null && r.ciHigh !== null ? `, 95% CI ${pct(r.ciLow)!.replace("%", "")} to ${pct(r.ciHigh)}` : "";
  return `${verb} ${r.k} of ${r.n} ${noun} (${pct(r.rate)}${ci}).`;
}

export const ANSWER_KEY_TEXT: Record<LanguageMetrics["answerKey"], string> = {
  fcc_human: "Official FCC human translations",
  human_reviewed: "Human-reviewed translations",
  model_passed_unreviewed: "Machine translations that passed our checks, not professionally reviewed",
};

/** Real measurements only: the fixture (placeholder: true) and empty runs count as "not measured". */
export function measuredLanguages(m: HarnessMetrics | null): LanguageMetrics[] {
  if (!m || m.placeholder) return [];
  return m.languages.filter((l) => l.corrupted.overall.fullGate.n > 0);
}
