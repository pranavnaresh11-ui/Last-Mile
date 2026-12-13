import type { HarnessMetrics, LanguageMetrics } from "@/contracts";
import type { CaseRow } from "@/features/honesty/loadMetrics";
import type { FalseAlarmSplit } from "@/features/honesty/metricsView";

/** What the harness would test for one language, read from the files the harness itself reads. */
export interface PlanLanguage {
  code: string;
  name: string;
  /** Where clean texts come from: official FCC human translations, or model drafts that passed the gate. */
  answerKey: LanguageMetrics["answerKey"];
  /** Official FCC translations available as clean texts; null for languages without FCC templates. */
  fccCleanTexts: number | null;
  glossary: { total: number; sourced: number };
  negationWords: { total: number; sourced: number };
}

/** The exact command that produces data/metrics/verification-metrics.json and data/harness/cases-<lang>.json. */
export const HARNESS_COMMAND = "DAILY_MODEL_CALL_CAP=1600 pnpm harness --lang vi,bn --limit 80 --seed 13 --mode live --write-metrics";
export const METRICS_FILE = "data/metrics/verification-metrics.json";
export const CASES_FILE = "data/harness/cases-<lang>.json";

/** Why a language's per-case file is or is not shown. */
export type CasesState = "ok" | "missing" | "mismatch";

/** Everything the Regression Lab renders. Built on the server from files; serializable. */
export interface LabData {
  metrics: HarnessMetrics | null;
  metricsProblem: string | null;
  cases: Record<string, CaseRow[] | null>;
  casesState: Record<string, CasesState>;
  falseAlarmSplits: Record<string, FalseAlarmSplit | null>;
  languageNames: Record<string, string>;
  plan: PlanLanguage[];
  /** The prompt set compiled into this build (the run file does not record its own). */
  promptVersion: string | null;
}
