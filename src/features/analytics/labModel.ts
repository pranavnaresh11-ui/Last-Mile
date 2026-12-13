// Translation Regression Lab view model. Pure: every number here is a count from the harness output
// (data/metrics/verification-metrics.json and data/harness/cases-<lang>.json) or a Wilson interval on
// those counts. Nothing is estimated, smoothed or filled in: no data gives null, never a number.
import type { HarnessMetrics, LanguageMetrics, Rate } from "@/contracts";
import { toRate } from "@/core/metrics/rate";
import { CORRUPTION_LABEL, measuredLanguages } from "@/features/honesty/metricsView";
import type { CaseRow } from "@/features/honesty/loadMetrics";

export type LabGate = "fullGate" | "rulesOnly";
export const GATE_LABEL: Record<LabGate, string> = { fullGate: "Full gate", rulesOnly: "Rules only" };
export const GATE_HINT: Record<LabGate, string> = {
  fullGate: "Rule checks plus the independent AI check",
  rulesOnly: "Rule checks alone, no AI",
};

export const ALL = "all" as const;
export type LanguageFilter = typeof ALL | string;

const PASSED = "passed_automated";

export function corruptionLabel(type: string): string {
  if (type === "clean") return "Clean translation";
  if (type === "clean_false_alarm") return "Clean translation";
  return CORRUPTION_LABEL[type] ?? type.replace(/_/g, " ");
}

/** Replaces raw keys in a harness note (remove_negation, 911_outage_alert) with words. The case id keeps the raw key. */
export function plainNote(note: string): string {
  return note.replace(/\b[a-z0-9]+(?:_[a-z0-9]+)+\b/g, (key) => (CORRUPTION_LABEL[key] ? `"${CORRUPTION_LABEL[key]!.replace(/"/g, "'")}"` : key.replace(/_/g, " ")));
}

const OUTCOME_ORDER: Record<CaseOutcome, number> = { missed: 0, false_positive: 1, detected: 2, clean_passed: 3, not_applicable: 4 };

function pool(rates: Rate[]): Rate {
  return toRate(
    rates.reduce((s, r) => s + r.k, 0),
    rates.reduce((s, r) => s + r.n, 0),
  );
}

/** The measured languages a filter selects. An unknown code selects nothing (never "all" by accident). */
export function selectLanguages(metrics: HarnessMetrics | null, filter: LanguageFilter): LanguageMetrics[] {
  const langs = measuredLanguages(metrics);
  return filter === ALL ? langs : langs.filter((l) => l.languageCode === filter);
}

export interface LabTotals {
  /** Clean translations tested. */
  clean: number;
  /** Seeded errors that were applied and tested. */
  corrupted: number;
  /** Seeded errors that could not be planted in a text (not counted anywhere else). */
  notApplicable: number;
  /** k = seeded errors caught. */
  detected: Rate;
  /** Seeded errors that passed. */
  missed: number;
  /** k = seeded errors that passed, n = seeded errors tested. The number that matters most. */
  falsePass: Rate;
  /** k = clean translations not passed. */
  falsePositives: Rate;
  /** Clean translations sent to human review by the full gate (not tracked for rules only). */
  needsHuman: number | null;
  languages: number;
}

/** Totals for the selected languages under one gate. Counts are summed; the interval is recomputed on the sums. */
export function labTotals(langs: LanguageMetrics[], gate: LabGate): LabTotals | null {
  if (langs.length === 0) return null;
  const detected = pool(langs.map((l) => l.corrupted.overall[gate]));
  const falsePositives = pool(langs.map((l) => l.clean.falseAlarms[gate]));
  const missed = detected.n - detected.k;
  return {
    clean: langs.reduce((s, l) => s + l.clean.n, 0),
    corrupted: detected.n,
    notApplicable: langs.reduce((s, l) => s + Object.values(l.corrupted.byType).reduce((t, p) => t + p.notApplicable, 0), 0),
    detected,
    missed,
    falsePass: toRate(missed, detected.n),
    falsePositives,
    needsHuman: gate === "fullGate" ? langs.reduce((s, l) => s + l.needsHumanCount, 0) : null,
    languages: langs.length,
  };
}

export interface TypeRow {
  type: string;
  label: string;
  fullGate: Rate;
  rulesOnly: Rate;
  notApplicable: number;
  /** Seeded errors of this type that passed the full gate. */
  missedFull: number;
  /** Catch-rate points the AI check adds on top of the rules; null when not measured. */
  aiAddsPoints: number | null;
}

/** Catch rate per seeded error type, full gate next to rules only. Types never tested (n = 0) are kept and flagged by n. */
export function typeRows(langs: LanguageMetrics[]): TypeRow[] {
  const order: string[] = [];
  for (const l of langs) for (const t of Object.keys(l.corrupted.byType)) if (!order.includes(t)) order.push(t);
  return order.map((type) => {
    const parts = langs.map((l) => l.corrupted.byType[type]).filter((p): p is NonNullable<typeof p> => Boolean(p));
    const fullGate = pool(parts.map((p) => p.fullGate));
    const rulesOnly = pool(parts.map((p) => p.rulesOnly));
    return {
      type,
      label: corruptionLabel(type),
      fullGate,
      rulesOnly,
      notApplicable: parts.reduce((s, p) => s + p.notApplicable, 0),
      missedFull: fullGate.n - fullGate.k,
      aiAddsPoints: fullGate.rate === null || rulesOnly.rate === null ? null : Math.round((fullGate.rate - rulesOnly.rate) * 1000) / 10,
    };
  });
}

export interface MissItem {
  caseId: string;
  languageCode: string;
  type: string;
  label: string;
  text: string;
  note: string;
}

/** Every seeded error that passed the full gate, straight from the metrics file. Nothing is dropped or sampled. */
export function missedErrors(langs: LanguageMetrics[]): MissItem[] {
  return langs.flatMap((l) =>
    l.misses
      .filter((m) => m.type !== "clean_false_alarm")
      .map((m) => ({ caseId: m.caseId, languageCode: l.languageCode, type: m.type, label: corruptionLabel(m.type), text: m.text, note: plainNote(m.note) })),
  );
}

/** Every clean translation the full gate did not pass. */
export function falsePositiveItems(langs: LanguageMetrics[]): MissItem[] {
  return langs.flatMap((l) =>
    l.misses
      .filter((m) => m.type === "clean_false_alarm")
      .map((m) => ({ caseId: m.caseId, languageCode: l.languageCode, type: m.type, label: "Clean translation not passed", text: m.text, note: plainNote(m.note) })),
  );
}

export type CaseOutcome = "missed" | "detected" | "false_positive" | "clean_passed" | "not_applicable";

export const OUTCOME_LABEL: Record<CaseOutcome, string> = {
  missed: "Missed",
  detected: "Detected",
  false_positive: "Wrongly blocked",
  clean_passed: "Clean, passed",
  not_applicable: "Not applicable",
};

export interface CaseView {
  id: string;
  languageCode: string;
  type: string;
  label: string;
  outcome: CaseOutcome;
  /** Gate status under the selected gate, as recorded. */
  status: string;
  failedCheckIds: string[];
  text: string | null;
  description: string | null;
  alertTypeKey: string | null;
}

/** Classifies one recorded case under a gate. Rules-only needs the rules-only status; without it the case is left out. */
export function caseOutcome(c: CaseRow, gate: LabGate): CaseOutcome | null {
  const status = gate === "fullGate" ? c.status : c.rulesOnlyStatus;
  if (status === undefined) return null;
  if (c.type === "clean") return status === PASSED ? "clean_passed" : "false_positive";
  if (!c.applied) return "not_applicable";
  return status === PASSED ? "missed" : "detected";
}

export function caseViews(casesByLanguage: Record<string, CaseRow[] | null>, languageCodes: string[], gate: LabGate): CaseView[] {
  const out: CaseView[] = [];
  for (const code of languageCodes) {
    for (const c of casesByLanguage[code] ?? []) {
      const outcome = caseOutcome(c, gate);
      if (!outcome) continue;
      out.push({
        id: c.id,
        languageCode: code,
        type: c.type,
        label: corruptionLabel(c.type),
        outcome,
        status: (gate === "fullGate" ? c.status : c.rulesOnlyStatus) ?? c.status,
        // Failed check ids are recorded for the full gate run only.
        failedCheckIds: gate === "fullGate" ? c.failedCheckIds : [],
        text: c.text ?? null,
        description: c.description ? plainNote(c.description) : null,
        alertTypeKey: c.alertTypeKey ?? null,
      });
    }
  }
  // Weaknesses first: a reader should not have to sort to find a miss.
  return out.sort((a, b) => OUTCOME_ORDER[a.outcome] - OUTCOME_ORDER[b.outcome]);
}

/**
 * The per-case file is shown only when it is the same run as the metrics file: same clean count, same seeded
 * count and the same number caught by the full gate. Otherwise the page would show two sets of numbers that disagree.
 */
export function casesAgree(l: LanguageMetrics, cases: CaseRow[] | null): boolean {
  if (!cases) return false;
  const clean = cases.filter((c) => c.type === "clean");
  const applied = cases.filter((c) => c.type !== "clean" && c.applied);
  const caught = applied.filter((c) => c.status !== PASSED).length;
  return clean.length === l.clean.n && applied.length === l.corrupted.overall.fullGate.n && caught === l.corrupted.overall.fullGate.k;
}

export function outcomeCounts(cases: CaseView[]): Record<CaseOutcome, number> {
  const counts: Record<CaseOutcome, number> = { missed: 0, detected: 0, false_positive: 0, clean_passed: 0, not_applicable: 0 };
  for (const c of cases) counts[c.outcome] += 1;
  return counts;
}

/** Plain-language names for gate check ids, so a table never shows a raw id on its own. */
export const CHECK_LABEL: Record<string, string> = {
  source_has_instruction: "Original has an action",
  char_limit: "Fits the limit",
  encoding: "Safe characters",
  script: "Right writing system",
  numbers: "Numbers match",
  times: "Times match",
  location: "Places kept",
  negation_marker: '"Do not" kept',
  polarity: "Directions not flipped",
  hazard_term: "Hazard named",
  must_preserve: "Required items kept",
  glossary: "Approved terms",
  back_translation: "Back-translation",
  fact_protective_action: "Protective action kept",
  fact_negation: '"Do not" meaning kept',
  fact_direction: "Direction kept",
  fact_location: "Place kept",
  fact_hazard: "Hazard kept",
  fact_time: "Time kept",
  fact_numbers: "Numbers kept",
  no_added_instruction: "No added instruction",
};

export function checkLabel(id: string): string {
  return CHECK_LABEL[id] ?? id.replace(/_/g, " ");
}
