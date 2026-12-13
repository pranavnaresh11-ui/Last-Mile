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

export const CORRUPTION_LABEL: Record<string, string> = {
  remove_negation: 'Removed "do not"',
  reverse_direction: "Flipped direction",
  change_location: "Changed place",
  change_time: "Changed time",
  change_number: "Changed number",
  remove_action: "Removed action",
  change_hazard: "Changed hazard",
  wrong_hazard_transplant: "Wrong-hazard text",
};

export interface ChartRow {
  type: string;
  label: string;
  full: number;
  rules: number;
  fullErr: [number, number];
  rulesErr: [number, number];
  n: number;
}

/** Per corruption type: catch rate in percent for the full gate and rules only, with CI whiskers. Types with n = 0 are left out. */
export function chartRows(l: LanguageMetrics): ChartRow[] {
  const err = (r: Rate): [number, number] =>
    r.rate === null || r.ciLow === null || r.ciHigh === null ? [0, 0] : [(r.rate - r.ciLow) * 100, (r.ciHigh - r.rate) * 100];
  return Object.entries(l.corrupted.byType)
    .filter(([, p]) => p.fullGate.n > 0)
    .map(([type, p]) => ({
      type,
      label: CORRUPTION_LABEL[type] ?? type,
      full: (p.fullGate.rate ?? 0) * 100,
      rules: (p.rulesOnly.rate ?? 0) * 100,
      fullErr: err(p.fullGate),
      rulesErr: err(p.rulesOnly),
      n: p.fullGate.n,
    }));
}
