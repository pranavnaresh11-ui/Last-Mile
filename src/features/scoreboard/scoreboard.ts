import type { GateStatus, HarnessMetrics, LanguageMetrics, Rate } from "@/contracts";
import { toRate } from "@/core/metrics";
import type { HarnessCaseRow } from "./cases";
import { pctNumber } from "@/features/honesty/metricsView";

/**
 * Translator scoreboard (Planned item "Translator scoreboard"). Pure: built from the harness metrics file
 * (data/metrics/verification-metrics.json) and the per-case files (data/harness/cases-<lang>.json).
 * Every number is a count from those files with a Wilson 95% interval; nothing is estimated or filled in.
 */

/** The live harness run that writes the metrics file (scripts/harness/run.ts, docs/decisions/B.md). */
export const HARNESS_COMMAND =
  "LLM_MIN_INTERVAL_MS=15000 DAILY_MODEL_CALL_CAP=650 pnpm harness --lang vi,bn --limit 80 --seed 13 --mode live --write-metrics";
/** Prints the call and time estimate without any model call or key. */
export const ESTIMATE_COMMAND = "pnpm harness --lang vi,bn --limit 80 --seed 13 --mode live --estimate-only";

export type TranslatorKind = "fcc_template" | "human_reviewed" | "llm";

export interface Translator {
  /** Stable grouping key: "fcc_template", "human_reviewed" or "llm:<model id>". */
  key: string;
  kind: TranslatorKind;
  label: string;
  modelId: string | null;
}

export function translatorFor(answerKey: LanguageMetrics["answerKey"], generatorModelId: string | null): Translator {
  if (answerKey === "fcc_human") return { key: "fcc_template", kind: "fcc_template", label: "FCC official template (human translation)", modelId: null };
  if (answerKey === "human_reviewed") return { key: "human_reviewed", kind: "human_reviewed", label: "Human-reviewed translation", modelId: null };
  const id = generatorModelId?.trim() || null;
  return { key: `llm:${id ?? "unknown"}`, kind: "llm", label: "AI translator", modelId: id };
}

export interface DraftCounts {
  total: number;
  dropped: number;
  /** k = drafts that passed the gate when composed, of all composed drafts. */
  passedWhenComposed: Rate;
}

export interface ScoreRow {
  translator: Translator;
  languageCode: string;
  answerKey: LanguageMetrics["answerKey"];
  /** Clean translations that passed automated checks (full gate), of clean translations tested. */
  cleanPassed: Rate;
  cleanPassedRulesOnly: Rate;
  /** Seeded errors planted into this translator's texts that the gate caught. */
  seededCaught: Rate;
  seededCaughtRulesOnly: Rate;
  needsHuman: number;
  /** AI translator only: how many composed drafts passed before being kept (from the run's limitations note). */
  drafts: DraftCounts | null;
}

/**
 * The runner writes "<Language name>: clean texts are machine translations ... N of M composed drafts did not
 * pass and were dropped." into limitations. Returns null when no such line exists (then the page says so).
 */
export function draftCountsFor(limitations: string[], languageName: string): DraftCounts | null {
  for (const line of limitations) {
    if (!line.startsWith(`${languageName}:`)) continue;
    const m = /(\d+) of (\d+) composed drafts did not pass/.exec(line);
    if (!m) continue;
    const dropped = Number(m[1]);
    const total = Number(m[2]);
    if (!Number.isInteger(dropped) || !Number.isInteger(total) || dropped > total) return null;
    return { total, dropped, passedWhenComposed: toRate(total - dropped, total) };
  }
  return null;
}

export function scoreRow(l: LanguageMetrics, metrics: HarnessMetrics, languageName: string): ScoreRow {
  const translator = translatorFor(l.answerKey, metrics.modelIds.generator);
  const n = l.clean.n;
  return {
    translator,
    languageCode: l.languageCode,
    answerKey: l.answerKey,
    cleanPassed: toRate(n - l.clean.falseAlarms.fullGate.k, n),
    cleanPassedRulesOnly: toRate(n - l.clean.falseAlarms.rulesOnly.k, n),
    seededCaught: l.corrupted.overall.fullGate,
    seededCaughtRulesOnly: l.corrupted.overall.rulesOnly,
    needsHuman: l.needsHumanCount,
    drafts: translator.kind === "llm" ? draftCountsFor(metrics.limitations, languageName) : null,
  };
}

export interface SharedColumn {
  languageCode: string;
  translator: Translator;
  /** Clean texts that passed, over the shared alert types only. */
  sharedPassed: Rate;
}

export interface SharedSet {
  /** Alert types that have a clean text from the same English FCC source in every compared column. */
  sharedTypes: string[];
  /** Every alert type seen in any column, for the per-type table. */
  allTypes: string[];
  columns: SharedColumn[];
  /** status[alertTypeKey][languageCode]: full-gate status of the clean text, or null when that column has none. */
  status: Record<string, Record<string, GateStatus | null>>;
}

/**
 * Clean cases built from the English FCC template (id "<lang>:<alertTypeKey>:clean"). The AI translator's
 * demo-alert case has a different id and is left out so every column answers the same English sources.
 */
export function templateCleanStatus(code: string, rows: HarnessCaseRow[]): Map<string, GateStatus> {
  const out = new Map<string, GateStatus>();
  for (const r of rows) {
    if (r.type !== "clean" || !r.applied) continue;
    if (r.id !== `${code}:${r.alertTypeKey}:clean`) continue;
    out.set(r.alertTypeKey, r.status);
  }
  return out;
}

export function sharedSet(rows: ScoreRow[], casesByLang: Record<string, HarnessCaseRow[] | undefined>): SharedSet | null {
  const withCases = rows.filter((r) => casesByLang[r.languageCode]);
  if (withCases.length < 2) return null;
  const per = new Map(withCases.map((r) => [r.languageCode, templateCleanStatus(r.languageCode, casesByLang[r.languageCode]!)]));
  const allTypes = [...new Set([...per.values()].flatMap((m) => [...m.keys()]))].sort();
  const sharedTypes = allTypes.filter((t) => [...per.values()].every((m) => m.has(t)));
  const status: SharedSet["status"] = {};
  for (const t of allTypes) status[t] = Object.fromEntries(withCases.map((r) => [r.languageCode, per.get(r.languageCode)!.get(t) ?? null]));
  const columns = withCases.map((r) => {
    const m = per.get(r.languageCode)!;
    return {
      languageCode: r.languageCode,
      translator: r.translator,
      sharedPassed: toRate(sharedTypes.filter((t) => m.get(t) === "passed_automated").length, sharedTypes.length),
    };
  });
  return { sharedTypes, allTypes, columns, status };
}

export type Scoreboard =
  | { state: "not_measured"; reason: "missing" | "placeholder" | "empty" }
  | {
      state: "measured";
      rows: ScoreRow[];
      /** Translator groups (fcc_template, llm:<model id>, ...) in display order. */
      groups: { translator: Translator; rows: ScoreRow[] }[];
      shared: SharedSet | null;
      /** Languages measured without a per-case file (the shared table cannot use them). */
      missingCaseFiles: string[];
      run: { runAt: string; gitSha: string; generator: string | null; verifier: string | null };
    };

const KIND_ORDER: Record<TranslatorKind, number> = { fcc_template: 0, human_reviewed: 1, llm: 2 };

export function buildScoreboard(
  metrics: HarnessMetrics | null,
  casesByLang: Record<string, HarnessCaseRow[] | undefined>,
  languageName: (code: string) => string,
): Scoreboard {
  if (!metrics) return { state: "not_measured", reason: "missing" };
  if (metrics.placeholder) return { state: "not_measured", reason: "placeholder" };
  const measured = metrics.languages.filter((l) => l.clean.n > 0 || l.corrupted.overall.fullGate.n > 0);
  if (measured.length === 0) return { state: "not_measured", reason: "empty" };
  const rows = measured
    .map((l) => scoreRow(l, metrics, languageName(l.languageCode)))
    .sort((a, b) => KIND_ORDER[a.translator.kind] - KIND_ORDER[b.translator.kind] || a.languageCode.localeCompare(b.languageCode));
  const groups: { translator: Translator; rows: ScoreRow[] }[] = [];
  for (const r of rows) {
    const g = groups.find((x) => x.translator.key === r.translator.key);
    if (g) g.rows.push(r);
    else groups.push({ translator: r.translator, rows: [r] });
  }
  return {
    state: "measured",
    rows,
    groups,
    shared: sharedSet(rows, casesByLang),
    missingCaseFiles: rows.filter((r) => !casesByLang[r.languageCode]).map((r) => r.languageCode),
    run: { runAt: metrics.runAt, gitSha: metrics.gitSha, generator: metrics.modelIds.generator, verifier: metrics.modelIds.verifier },
  };
}

/** "39/40 (97.5%, 95% CI 87.1–99.5%)"; "not measured (n = 0)" when nothing was counted. Truncates, never rounds up. */
export function formatRate(r: Rate): string {
  if (r.n === 0 || r.rate === null) return "not measured (n = 0)";
  const p = (x: number) => pctNumber(x).toFixed(1);
  const ci = r.ciLow !== null && r.ciHigh !== null ? `, 95% CI ${p(r.ciLow)}–${p(r.ciHigh)}%` : "";
  return `${r.k}/${r.n} (${p(r.rate)}%${ci})`;
}
