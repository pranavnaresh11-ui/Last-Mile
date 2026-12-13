import type { HarnessMetrics, LanguageMetrics, Rate } from "@/contracts";

/**
 * A measured rate as a percent number with one decimal, rounded to nearest so it matches the README and the
 * submission (79/80 = 98.8%). Guards: a rate below 100% never shows 100.0, and a rate above 0 never shows 0.0.
 * (Shares of people, e.g. the 36.7% template gap, keep their own round-down rule in features/alert/labels.ts.)
 */
export function pctNumber(x: number): number {
  const v = Math.round(x * 1000) / 10;
  if (x < 1 && v >= 100) return 99.9;
  if (x > 0 && v <= 0) return 0.1;
  return v;
}

/** "97.5%": one decimal, rounded to nearest (see pctNumber). */
export function pct(x: number | null): string | null {
  if (x === null || !Number.isFinite(x)) return null;
  return `${pctNumber(x).toFixed(1)}%`;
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

export interface FalseAlarmSplit {
  n: number;
  /** Clean cases not passed, for any reason (same number as the metrics file). */
  all: number;
  /** Clean cases whose only failure was the 360-character limit (official text longer than a phone alert). */
  lengthOnly: number;
  /** Clean cases not passed for any reason other than the length limit. */
  otherThanLength: number;
}

/**
 * Svar's 02:20 decision: show the clean false-alarm rate with and without length-limit failures.
 * Built from the per-case harness file; returns null unless it agrees with the metrics file (same n and
 * the same false-alarm count), so the page never shows two numbers that disagree.
 */
export function falseAlarmSplit(l: LanguageMetrics, cases: { type: string; applied: boolean; status: string; failedCheckIds: string[] }[] | null): FalseAlarmSplit | null {
  if (!cases) return null;
  const clean = cases.filter((c) => c.type === "clean" && c.applied);
  const notPassed = clean.filter((c) => c.status !== "passed_automated");
  if (clean.length !== l.clean.n || notPassed.length !== l.clean.falseAlarms.fullGate.k) return null;
  const lengthOnly = notPassed.filter((c) => c.failedCheckIds.length > 0 && c.failedCheckIds.every((id) => id === "char_limit")).length;
  return { n: clean.length, all: notPassed.length, lengthOnly, otherThanLength: notPassed.length - lengthOnly };
}

export function splitSentence(s: FalseAlarmSplit): string {
  const share = (k: number) => (s.n === 0 ? "" : ` (${pct(k / s.n)})`);
  return `Of the ${s.all} clean translations not passed, ${s.lengthOnly} failed only because the text is longer than the 360-character phone-alert limit. Not passed for any other reason: ${s.otherThanLength} of ${s.n}${share(s.otherThanLength)}.`;
}

export const LENGTH_EXPLANATION =
  "Some official FCC translations are longer than a phone alert can carry (360 characters). Blocking them is a real finding, not a checking error: those texts would be cut off on a phone.";
