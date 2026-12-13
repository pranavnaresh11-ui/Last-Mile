import "server-only";
import { fccCleanItems } from "@/core/harness/cases";
import { loadFccTemplates } from "@/core/fcc";
import { getLanguageConfig, listLanguageInfos } from "@/core/languages";
import { PROMPT_VERSION } from "@/core/llm/prompts";
import { loadCases, loadMetrics } from "@/features/honesty/loadMetrics";
import { falseAlarmSplit, measuredLanguages } from "@/features/honesty/metricsView";
import { casesAgree } from "./labModel";
import type { CasesState, LabData, PlanLanguage } from "./plan";

/** The planned corpus, read from the same files the harness reads. A missing FCC file gives null counts, not a guess. */
function loadPlan(): PlanLanguage[] {
  let templates: ReturnType<typeof loadFccTemplates> | null = null;
  try {
    templates = loadFccTemplates();
  } catch {
    templates = null;
  }
  return listLanguageInfos().map((info) => ({
    code: info.code,
    name: info.name,
    answerKey: info.hasFccAnswerKey ? ("fcc_human" as const) : ("model_passed_unreviewed" as const),
    fccCleanTexts: info.hasFccAnswerKey && templates ? fccCleanItems(templates, info.code).length : null,
    glossary: { total: info.glossary.total, sourced: info.glossary.sourced },
    negationWords: { total: info.negationMarkers.count, sourced: info.negationMarkers.sourced },
  }));
}

/** Everything the Regression Lab shows, from files only. A per-case file from a different run is withheld. */
export function loadLab(): LabData {
  const { metrics, problem } = loadMetrics();
  const cases: LabData["cases"] = {};
  const casesState: Record<string, CasesState> = {};
  const falseAlarmSplits: LabData["falseAlarmSplits"] = {};
  const languageNames: Record<string, string> = {};
  for (const info of listLanguageInfos()) languageNames[info.code] = info.name;
  for (const l of measuredLanguages(metrics)) {
    const rows = loadCases(l.languageCode);
    const ok = casesAgree(l, rows);
    cases[l.languageCode] = ok ? rows : null;
    casesState[l.languageCode] = ok ? "ok" : rows ? "mismatch" : "missing";
    falseAlarmSplits[l.languageCode] = falseAlarmSplit(l, rows);
    languageNames[l.languageCode] ??= getLanguageConfig(l.languageCode)?.name ?? l.languageCode;
  }
  return { metrics, metricsProblem: problem, cases, casesState, falseAlarmSplits, languageNames, plan: loadPlan(), promptVersion: PROMPT_VERSION };
}
