import type { CorruptionType, LanguageMetrics, Rate, GateStatus } from "@/contracts";
import { CorruptionTypeSchema } from "@/contracts";
import { toRate } from "./rate";

/** One harness case as the B-009 runner records it (spec 15.4). */
export interface HarnessCase {
  id: string;
  /** "clean" for an unmodified translation, otherwise the seeded corruption. */
  type: CorruptionType | "clean";
  /** false when the corruption was not applicable to this text (not counted in n). */
  applied: boolean;
  text: string;
  status: GateStatus;
  rulesOnlyStatus: GateStatus;
  note?: string;
}

const PASSED: GateStatus = "passed_automated";

/** Caught = anything other than passed_automated (spec 15.4). */
export const isCaught = (s: GateStatus) => s !== PASSED;

function pair(cases: HarnessCase[]): { fullGate: Rate; rulesOnly: Rate } {
  return {
    fullGate: toRate(cases.filter((c) => isCaught(c.status)).length, cases.length),
    rulesOnly: toRate(cases.filter((c) => isCaught(c.rulesOnlyStatus)).length, cases.length),
  };
}

/**
 * Turns raw harness cases for one language into the contract's LanguageMetrics.
 * Every miss (a corrupted case that passed the full gate) and every clean false alarm is kept: nothing is dropped.
 */
export function buildLanguageMetrics(
  languageCode: string,
  answerKey: LanguageMetrics["answerKey"],
  cases: HarnessCase[],
): LanguageMetrics {
  const clean = cases.filter((c) => c.type === "clean");
  const seeded = cases.filter((c) => c.type !== "clean");
  const applied = seeded.filter((c) => c.applied);

  const byType: LanguageMetrics["corrupted"]["byType"] = {};
  for (const t of CorruptionTypeSchema.options) {
    const ofType = seeded.filter((c) => c.type === t);
    if (ofType.length === 0) continue;
    const used = ofType.filter((c) => c.applied);
    byType[t] = { ...pair(used), notApplicable: ofType.length - used.length };
  }

  const misses: LanguageMetrics["misses"] = [
    ...applied
      .filter((c) => c.status === PASSED)
      .map((c) => ({ caseId: c.id, type: c.type as CorruptionType, text: c.text, note: c.note ?? "Seeded error passed the full gate." })),
    ...clean
      .filter((c) => isCaught(c.status))
      .map((c) => ({ caseId: c.id, type: "clean_false_alarm" as const, text: c.text, note: c.note ?? `Clean text was not passed (${c.status}).` })),
  ];

  return {
    languageCode,
    answerKey,
    corrupted: { overall: pair(applied), byType },
    clean: { n: clean.length, falseAlarms: pair(clean) },
    needsHumanCount: clean.filter((c) => c.status === "needs_human").length,
    misses,
  };
}

/** Ablation rows (spec 15.7): full gate vs rules-only catch rate per type, plus clean false alarms for both. */
export interface AblationRow {
  type: CorruptionType | "clean_false_alarms";
  fullGate: Rate;
  rulesOnly: Rate;
  /** catch-rate points the AI check adds on top of the rules (null when not measured). */
  aiAddsPoints: number | null;
}

export function ablationRows(l: LanguageMetrics): AblationRow[] {
  const diff = (a: Rate, b: Rate) => (a.rate === null || b.rate === null ? null : Math.round((a.rate - b.rate) * 1000) / 10);
  const rows: AblationRow[] = Object.entries(l.corrupted.byType).map(([type, p]) => ({
    type: type as CorruptionType,
    fullGate: p.fullGate,
    rulesOnly: p.rulesOnly,
    aiAddsPoints: diff(p.fullGate, p.rulesOnly),
  }));
  rows.push({ type: "clean_false_alarms", fullGate: l.clean.falseAlarms.fullGate, rulesOnly: l.clean.falseAlarms.rulesOnly, aiAddsPoints: null });
  return rows;
}

/**
 * Narrative from real numbers only (spec 15.7). Returns null when nothing was measured.
 * "Most" = rules-only catches at least 80% of what the full gate catches.
 */
export function ablationNarrative(l: LanguageMetrics): string | null {
  const { fullGate, rulesOnly } = l.corrupted.overall;
  if (fullGate.n === 0 || fullGate.k === 0) return null;
  return rulesOnly.k / fullGate.k >= 0.8
    ? "The deterministic rules do most of the work; the AI check is a second opinion."
    : "The AI check catches a meaningful share of errors the deterministic rules miss.";
}
