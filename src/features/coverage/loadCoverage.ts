import "server-only";
import fs from "node:fs";
import path from "node:path";
import type { Glossary } from "@/contracts";
import { loadFccTemplates } from "@/core/fcc";
import { getGlossary, getLanguageConfig } from "@/core/languages";
import { loadAllHarnessCases } from "@/features/scoreboard/loadHarness";
import { appCodeFor, buildCoverageMatrix, type AlertTypeRow, type CoverageMatrix } from "./matrix";

interface FccSummary {
  sourceUrl: string;
  retrievedAt: string;
  languages: string[];
  alertTypes: AlertTypeRow[];
  anomalies: string[];
}

function readSummary(): FccSummary | null {
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(process.cwd(), "data", "fcc", "summary.json"), "utf8")) as Partial<FccSummary>;
    return {
      sourceUrl: typeof raw.sourceUrl === "string" ? raw.sourceUrl : "",
      retrievedAt: typeof raw.retrievedAt === "string" ? raw.retrievedAt : "",
      languages: Array.isArray(raw.languages) ? raw.languages.filter((x): x is string => typeof x === "string") : [],
      alertTypes: Array.isArray(raw.alertTypes) ? raw.alertTypes.map((a) => ({ alertTypeKey: String(a.alertTypeKey), fccTitle: String(a.fccTitle) })) : [],
      anomalies: Array.isArray(raw.anomalies) ? raw.anomalies.filter((x): x is string => typeof x === "string") : [],
    };
  } catch {
    return null;
  }
}

/** Glossary codes present in content/glossary (read-only). */
function glossaryCodes(): string[] {
  try {
    return fs
      .readdirSync(path.join(process.cwd(), "content", "glossary"))
      .filter((f) => /^[a-z]{2,3}\.json$/.test(f))
      .map((f) => f.slice(0, -5))
      .sort();
  } catch {
    return [];
  }
}

const displayNames = new Intl.DisplayNames(["en"], { type: "language" });

/** Name for a column: the research config name when there is one, else the standard English language name. */
export function languageDisplayName(id: string): string {
  if (id === "en") return "English (source)";
  const config = getLanguageConfig(appCodeFor(id));
  if (config && appCodeFor(id) === id) return config.name;
  try {
    return displayNames.of(id) ?? id;
  } catch {
    return id;
  }
}

export interface CoverageData {
  matrix: CoverageMatrix;
  sourceUrl: string;
  retrievedAt: string;
  anomalies: string[];
  harnessUnreadable: string[];
}

export function loadCoverage(): CoverageData {
  const templates = loadFccTemplates();
  const summary = readSummary();
  const glossaries: Record<string, Glossary> = {};
  for (const code of glossaryCodes()) {
    const g = getGlossary(code);
    if (g) glossaries[code] = g;
  }
  const harness = loadAllHarnessCases();
  const matrix = buildCoverageMatrix({
    templates,
    alertTypes: summary?.alertTypes ?? [],
    templateLanguages: summary?.languages ?? [],
    glossaries,
    harnessCases: harness.byLanguage,
    languageName: languageDisplayName,
  });
  return {
    matrix,
    sourceUrl: summary?.sourceUrl ?? "",
    retrievedAt: summary?.retrievedAt ?? "",
    anomalies: summary?.anomalies ?? [],
    harnessUnreadable: harness.unreadable,
  };
}
