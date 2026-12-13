// Pure parsers for the human-sourced files in content/ (BUILD_SPEC 6.12, task A-007).
// Isomorphic: no fs here. Scripts and tests pass JSON in; the server loader reads files.
//
// Items are validated one by one: an invalid item (for example a missing source) is reported
// and excluded, instead of discarding the whole file. AGENTS.md rule 11: anything not sourced
// is excluded from checks.
import { z } from "zod";
import {
  GlossaryEntrySchema,
  LanguageConfigSchema,
  MustPreserveItemSchema,
  type Glossary,
  type LanguageConfig,
  type LanguageInfo,
  type MustPreserve,
} from "@/contracts";

export interface ParseResult<T> {
  /** null when the file is unusable as a whole. */
  value: T | null;
  /** Human-readable problems (file-level or per item). */
  errors: string[];
  /** Raw item counts before per-item validation, for "count vs sourced" displays. */
  rawCounts: Record<string, number>;
}

function issues(err: z.ZodError): string {
  return err.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`).join("; ");
}

function asArray(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}

function validItems<T>(raw: unknown[], schema: z.ZodType<T>, label: string, errors: string[]): T[] {
  const out: T[] = [];
  raw.forEach((item, i) => {
    const r = schema.safeParse(item);
    if (r.success) out.push(r.data);
    else errors.push(`${label}[${i}] excluded: ${issues(r.error)}`);
  });
  return out;
}

const LanguageConfigShell = LanguageConfigSchema.omit({ negationMarkers: true, directionPairs: true, amPm: true }).extend({
  negationMarkers: z.array(z.unknown()),
  directionPairs: z.array(z.unknown()),
  amPm: z.unknown(),
});
const NegationSchema = LanguageConfigSchema.shape.negationMarkers.element;
const DirectionPairSchema = LanguageConfigSchema.shape.directionPairs.element;
const AmPmSchema = LanguageConfigSchema.shape.amPm;

export function parseLanguageConfig(json: unknown, expectedCode?: string): ParseResult<LanguageConfig> {
  const errors: string[] = [];
  const shell = LanguageConfigShell.safeParse(json);
  const obj = (json ?? {}) as Record<string, unknown>;
  const rawCounts = { negationMarkers: asArray(obj.negationMarkers).length, directionPairs: asArray(obj.directionPairs).length };
  if (!shell.success) return { value: null, errors: [`invalid language config: ${issues(shell.error)}`], rawCounts };
  if (expectedCode && shell.data.code !== expectedCode) {
    return { value: null, errors: [`code "${shell.data.code}" does not match file name "${expectedCode}"`], rawCounts };
  }
  const negationMarkers = validItems(shell.data.negationMarkers, NegationSchema, "negationMarkers", errors);
  const directionPairs = validItems(shell.data.directionPairs, DirectionPairSchema, "directionPairs", errors);
  let amPm: LanguageConfig["amPm"] = null;
  if (shell.data.amPm !== null && shell.data.amPm !== undefined) {
    const r = AmPmSchema.safeParse(shell.data.amPm);
    if (r.success) amPm = r.data;
    else errors.push(`amPm excluded: ${issues(r.error)}`);
  }
  if (shell.data.nativeDigits !== null && Array.from(shell.data.nativeDigits).length !== 10) {
    errors.push("nativeDigits must list exactly ten digits (0-9); ignored");
  }
  const nativeDigits =
    shell.data.nativeDigits !== null && Array.from(shell.data.nativeDigits).length === 10 ? shell.data.nativeDigits : null;
  return { value: { ...shell.data, negationMarkers, directionPairs, amPm, nativeDigits }, errors, rawCounts };
}

export function parseGlossary(json: unknown, expectedCode?: string): ParseResult<Glossary> {
  const errors: string[] = [];
  const shell = z.object({ code: z.string(), entries: z.array(z.unknown()) }).safeParse(json);
  const rawCounts = { entries: asArray((json as Record<string, unknown> | null)?.entries).length };
  if (!shell.success) return { value: null, errors: [`invalid glossary: ${issues(shell.error)}`], rawCounts };
  if (expectedCode && shell.data.code !== expectedCode) {
    return { value: null, errors: [`code "${shell.data.code}" does not match file name "${expectedCode}"`], rawCounts };
  }
  const entries = validItems(shell.data.entries, GlossaryEntrySchema, "entries", errors);
  const seen = new Set<string>();
  for (const e of entries) {
    if (seen.has(e.key)) errors.push(`duplicate glossary key "${e.key}"`);
    seen.add(e.key);
  }
  return { value: { code: shell.data.code, entries }, errors, rawCounts };
}

export function parseMustPreserve(json: unknown): ParseResult<MustPreserve> {
  const errors: string[] = [];
  const shell = z.object({ source: z.string(), alertTypes: z.record(z.string(), z.array(z.unknown())) }).safeParse(json);
  if (!shell.success) return { value: null, errors: [`invalid must-preserve file: ${issues(shell.error)}`], rawCounts: {} };
  const alertTypes: MustPreserve["alertTypes"] = {};
  const rawCounts: Record<string, number> = {};
  for (const [type, items] of Object.entries(shell.data.alertTypes)) {
    rawCounts[type] = items.length;
    alertTypes[type] = validItems(items, MustPreserveItemSchema, `alertTypes.${type}`, errors);
  }
  return { value: { source: shell.data.source, alertTypes }, errors, rawCounts };
}

/** Base language codes present in an FCC template file (e.g. "zh-Hans" counts as "zh"). Tolerates array or { templates } shapes. */
export function fccLanguagesFromTemplates(json: unknown): Set<string> {
  const list = Array.isArray(json) ? json : asArray((json as Record<string, unknown> | null)?.templates);
  const out = new Set<string>();
  for (const t of list) {
    const rec = t as Record<string, unknown> | null;
    const lang = rec?.language ?? rec?.languageCode ?? rec?.lang;
    if (typeof lang === "string" && lang.length > 0) out.add(lang.split("-")[0]!.toLowerCase());
  }
  return out;
}

/** Summary for /api/languages. Counts come from the parsed files; "sourced" means valid with a source. */
export function buildLanguageInfo(
  config: ParseResult<LanguageConfig>,
  glossary: ParseResult<Glossary> | null,
  fccAnswerKeyLanguages: Set<string>,
): LanguageInfo | null {
  const c = config.value;
  if (!c) return null;
  const entries = glossary?.value?.entries ?? [];
  return {
    code: c.code,
    name: c.name,
    nativeName: c.nativeName,
    script: c.script,
    fccTemplateLanguage: c.fccTemplateLanguage,
    hasFccAnswerKey: fccAnswerKeyLanguages.has(c.code),
    negationMarkers: { count: config.rawCounts.negationMarkers ?? 0, sourced: c.negationMarkers.length },
    directionPairs: { count: config.rawCounts.directionPairs ?? 0, sourced: c.directionPairs.length },
    glossary: {
      total: glossary?.rawCounts.entries ?? 0,
      sourced: entries.filter((e) => e.status === "sourced").length,
      needsReview: entries.filter((e) => e.status === "needsReview").length,
    },
    ttsLang: c.ttsLang,
  };
}
