// Server-side loader for content/ (task A-007). Never crashes on a bad file: it logs the
// problem, treats the file as missing, and reports it through contentWarnings() for /api/health.
// Node-only (uses fs). Deliberately no `import "server-only"`: Lane B's harness script imports this through tsx.
import fs from "node:fs";
import path from "node:path";
import type { Glossary, LanguageConfig, LanguageInfo, MustPreserve } from "@/contracts";
import {
  buildLanguageInfo,
  fccLanguagesFromTemplates,
  parseGlossary,
  parseLanguageConfig,
  parseMustPreserve,
  type ParseResult,
} from "./parse";

export * from "./parse";

const ROOT = process.cwd();
const CONTENT = path.join(ROOT, "content");
const LANG_DIR = path.join(CONTENT, "languages");
const GLOSSARY_DIR = path.join(CONTENT, "glossary");
const MUST_PRESERVE = path.join(CONTENT, "must-preserve.json");
const FCC_TEMPLATES = path.join(ROOT, "data", "fcc", "templates.json");

const CODE_RE = /^[a-z]{2,3}$/;

interface Cached<T> {
  mtimeMs: number;
  result: ParseResult<T>;
}
const cache = new Map<string, Cached<unknown>>();
const logged = new Set<string>();

/** Reads and parses a JSON file, re-reading only when it changes. Missing file → null. */
function readParsed<T>(file: string, parse: (json: unknown) => ParseResult<T>): ParseResult<T> | null {
  let stat: fs.Stats;
  try {
    stat = fs.statSync(file);
  } catch {
    cache.delete(file);
    return null;
  }
  const hit = cache.get(file) as Cached<T> | undefined;
  if (hit && hit.mtimeMs === stat.mtimeMs) return hit.result;

  let result: ParseResult<T>;
  try {
    result = parse(JSON.parse(fs.readFileSync(file, "utf8")));
  } catch (err) {
    result = { value: null, errors: [`not valid JSON: ${err instanceof Error ? err.message : String(err)}`], rawCounts: {} };
  }
  const rel = path.relative(ROOT, file).replaceAll("\\", "/");
  for (const e of result.errors) {
    const msg = `[content] ${rel}: ${e}`;
    if (!logged.has(msg)) {
      logged.add(msg);
      console.error(msg);
    }
  }
  cache.set(file, { mtimeMs: stat.mtimeMs, result });
  return result;
}

function configResult(code: string): ParseResult<LanguageConfig> | null {
  if (!CODE_RE.test(code)) return null;
  return readParsed(path.join(LANG_DIR, `${code}.json`), (j) => parseLanguageConfig(j, code));
}

function glossaryResult(code: string): ParseResult<Glossary> | null {
  if (!CODE_RE.test(code)) return null;
  return readParsed(path.join(GLOSSARY_DIR, `${code}.json`), (j) => parseGlossary(j, code));
}

function codesIn(dir: string): string[] {
  try {
    return fs
      .readdirSync(dir)
      .filter((f) => f.endsWith(".json"))
      .map((f) => f.slice(0, -".json".length))
      .filter((c) => CODE_RE.test(c))
      .sort();
  } catch {
    return [];
  }
}

export function getLanguageConfig(code: string): LanguageConfig | null {
  return configResult(code)?.value ?? null;
}

/** All valid glossary entries, including needsReview ones (callers that run checks use sourcedEntries()). */
export function getGlossary(code: string): Glossary | null {
  return glossaryResult(code)?.value ?? null;
}

export function getMustPreserve(): MustPreserve | null {
  return readParsed(MUST_PRESERVE, parseMustPreserve)?.value ?? null;
}

let fccCache: { mtimeMs: number; langs: Set<string> } | null = null;
/** Base language codes that have an FCC answer-key template (data/fcc/templates.json, Lane B's B-004 output). */
export function fccAnswerKeyLanguages(): Set<string> {
  try {
    const stat = fs.statSync(FCC_TEMPLATES);
    if (fccCache && fccCache.mtimeMs === stat.mtimeMs) return fccCache.langs;
    const langs = fccLanguagesFromTemplates(JSON.parse(fs.readFileSync(FCC_TEMPLATES, "utf8")));
    fccCache = { mtimeMs: stat.mtimeMs, langs };
    return langs;
  } catch {
    return new Set();
  }
}

export function listLanguageInfos(): LanguageInfo[] {
  const fcc = fccAnswerKeyLanguages();
  const out: LanguageInfo[] = [];
  for (const code of codesIn(LANG_DIR)) {
    const config = configResult(code);
    if (!config) continue;
    const info = buildLanguageInfo(config, glossaryResult(code), fcc);
    if (info) out.push(info);
  }
  // Languages with sourced "do not" words come first (alphabetical within each group), so a page that defaults
  // to the first language never opens on a partial, untested one.
  const partial = (l: LanguageInfo) => (l.negationMarkers.sourced > 0 ? 0 : 1);
  return out.sort((a, b) => partial(a) - partial(b) || a.code.localeCompare(b.code));
}

/** Every problem found in content/ files, for /api/health. */
export function contentWarnings(): string[] {
  const out: string[] = [];
  const add = (rel: string, r: ParseResult<unknown> | null) => {
    for (const e of r?.errors ?? []) out.push(`${rel}: ${e}`);
  };
  for (const code of codesIn(LANG_DIR)) add(`content/languages/${code}.json`, configResult(code));
  for (const code of codesIn(GLOSSARY_DIR)) add(`content/glossary/${code}.json`, glossaryResult(code));
  add("content/must-preserve.json", readParsed(MUST_PRESERVE, parseMustPreserve));
  return out;
}
