import type { Glossary } from "@/contracts";
import { FCC_LANGUAGE_TO_CODE, type FccTemplate } from "@/core/fcc/fill";
import type { HarnessCaseRow } from "@/features/scoreboard/cases";

/**
 * Alert-type by language coverage matrix, built only from files in the repo:
 * data/fcc/templates.json (FCC multilingual WEA templates), content/glossary/<code>.json (research-sourced
 * glossaries) and data/harness/cases-<code>.json (harness runs). Pure: callers pass the data in.
 */

export type CellStatus = "fcc_template" | "template_flagged" | "glossary_only" | "none";

export const CELL_LABEL: Record<CellStatus, string> = {
  fcc_template: "FCC template",
  template_flagged: "FCC row flagged",
  glossary_only: "Glossary only",
  none: "None",
};

export interface AlertTypeRow {
  alertTypeKey: string;
  fccTitle: string;
}

export interface LanguageColumn {
  /** Column id: the FCC template language ("zh-Hant") or the app language code ("bn"). */
  id: string;
  /** App language code used by glossaries and the harness ("zh" for both Chinese scripts). */
  appCode: string;
  name: string;
  isSource: boolean;
  /** Sourced glossary entries for this language (null when there is no glossary file). */
  glossarySourced: number | null;
}

export interface Cell {
  status: CellStatus;
  /** The FCC template text (only for fcc_template). */
  templateText: string | null;
  /** Why the FCC row is not used (only for template_flagged). */
  sourceIssue: string | null;
  /** Sourced glossary entries whose English trigger appears in this alert type's English FCC template. Null: no glossary. */
  glossaryMatches: { key: string; en: string; target: string }[] | null;
  /** Harness cases that count (clean + applied corruptions) for this alert type. Null: no harness file. */
  harnessCases: number | null;
}

export interface CoverageMatrix {
  alertTypes: AlertTypeRow[];
  languages: LanguageColumn[];
  /** cells[alertTypeKey][languageId] */
  cells: Record<string, Record<string, Cell>>;
  /** Per alert type: target languages (not the English source) with a usable FCC template. */
  rowTemplateCounts: Record<string, number>;
  /** Per language: alert types with a usable FCC template. */
  columnTemplateCounts: Record<string, number>;
  totals: { templateRows: number; usableTemplates: number; flaggedTemplates: number; targetLanguages: number; alertTypes: number };
}

export interface CoverageInput {
  templates: FccTemplate[];
  /** Alert types in display order (data/fcc/summary.json). Types only in templates are appended. */
  alertTypes: AlertTypeRow[];
  /** FCC template languages in display order (data/fcc/summary.json). */
  templateLanguages: string[];
  glossaries: Record<string, Glossary>;
  harnessCases: Record<string, HarnessCaseRow[]>;
  /** Display name for a column id (content config name, else Intl.DisplayNames, else the id). */
  languageName: (id: string) => string;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Sourced glossary entries whose English trigger appears (whole words, any case) in the English text. */
export function glossaryMatches(englishText: string, glossary: Glossary): { key: string; en: string; target: string }[] {
  const out: { key: string; en: string; target: string }[] = [];
  for (const e of glossary.entries) {
    if (e.status !== "sourced") continue;
    const hit = e.en.find((t) => t.trim() && new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRe(t.trim())}($|[^\\p{L}\\p{N}])`, "iu").test(englishText));
    if (hit) out.push({ key: e.key, en: hit, target: e.target });
  }
  return out;
}

export const appCodeFor = (id: string) => FCC_LANGUAGE_TO_CODE[id] ?? id;

export function buildCoverageMatrix(input: CoverageInput): CoverageMatrix {
  const { templates, glossaries, harnessCases, languageName } = input;

  const alertTypes = [...input.alertTypes];
  for (const t of templates) {
    if (!alertTypes.some((a) => a.alertTypeKey === t.alertTypeKey)) alertTypes.push({ alertTypeKey: t.alertTypeKey, fccTitle: t.fccTitle });
  }

  // Columns: English source, the FCC template languages, then any other language with a glossary or harness file.
  const ids: string[] = [...input.templateLanguages];
  for (const t of templates) if (!ids.includes(t.language)) ids.push(t.language);
  const covered = new Set(ids.map(appCodeFor));
  const extra = [...new Set([...Object.keys(glossaries), ...Object.keys(harnessCases)])].filter((c) => !covered.has(c)).sort();
  ids.push(...extra);
  const ordered = [...ids.filter((id) => id === "en"), ...ids.filter((id) => id !== "en")];

  const languages: LanguageColumn[] = ordered.map((id) => {
    const appCode = appCodeFor(id);
    const g = glossaries[appCode];
    return {
      id,
      appCode,
      name: languageName(id),
      isSource: id === "en",
      glossarySourced: g ? g.entries.filter((e) => e.status === "sourced").length : null,
    };
  });

  const cells: CoverageMatrix["cells"] = {};
  const rowTemplateCounts: Record<string, number> = {};
  const columnTemplateCounts: Record<string, number> = Object.fromEntries(languages.map((l) => [l.id, 0]));
  let usable = 0;
  let flagged = 0;

  for (const a of alertTypes) {
    const english = templates.find((t) => t.alertTypeKey === a.alertTypeKey && t.language === "en" && !t.sourceIssue);
    cells[a.alertTypeKey] = {};
    rowTemplateCounts[a.alertTypeKey] = 0;
    for (const l of languages) {
      const rows = templates.filter((t) => t.alertTypeKey === a.alertTypeKey && t.language === l.id);
      const good = rows.find((t) => !t.sourceIssue) ?? null;
      const bad = rows.find((t) => t.sourceIssue) ?? null;
      const g = glossaries[l.appCode];
      const cases = harnessCases[l.appCode];
      const status: CellStatus = good ? "fcc_template" : bad ? "template_flagged" : g && !l.isSource ? "glossary_only" : "none";
      if (good) {
        usable++;
        columnTemplateCounts[l.id]!++;
        if (!l.isSource) rowTemplateCounts[a.alertTypeKey]!++;
      } else if (bad) flagged++;
      cells[a.alertTypeKey]![l.id] = {
        status,
        templateText: good?.text ?? null,
        sourceIssue: good ? null : (bad?.sourceIssue ?? null),
        glossaryMatches: g && !l.isSource ? (english ? glossaryMatches(english.text, g) : []) : null,
        harnessCases: cases ? cases.filter((c) => c.applied && c.alertTypeKey === a.alertTypeKey).length : null,
      };
    }
  }

  return {
    alertTypes,
    languages,
    cells,
    rowTemplateCounts,
    columnTemplateCounts,
    totals: {
      templateRows: templates.length,
      usableTemplates: usable,
      flaggedTemplates: flagged,
      targetLanguages: languages.filter((l) => !l.isSource).length,
      alertTypes: alertTypes.length,
    },
  };
}

/**
 * Census ACS language categories (B16001) that have no FCC template, no glossary and no harness cases.
 * `acs` is the ACS language list from src/core/geo/languageCodes.ts.
 */
export function uncoveredAcsLanguages(acs: readonly { code: string; name: string }[], m: CoverageMatrix): { code: string; name: string }[] {
  const covered = new Set(m.languages.map((l) => l.appCode));
  return acs.filter((a) => a.code !== "en" && !covered.has(a.code));
}

/** Slot differences and source notes from data/fcc/summary.json that mention this alert type. */
export function anomaliesFor(anomalies: string[], alertTypeKey: string): string[] {
  return anomalies.filter((a) => a.includes(`/${alertTypeKey}:`) || a.includes(`/${alertTypeKey} `));
}
