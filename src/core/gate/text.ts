// Text normalization and token-aware term matching for the rule checks (BUILD_SPEC 11.3).
// Pure and isomorphic.
import type { LanguageConfig } from "@/contracts";

const ARABIC_INDIC = "٠١٢٣٤٥٦٧٨٩";
const PERSIAN = "۰۱۲۳۴۵۶۷۸۹";

function digitMap(native: string | null | undefined): Map<string, string> {
  const map = new Map<string, string>();
  const add = (digits: string) => Array.from(digits).forEach((d, i) => map.set(d, String(i)));
  add(ARABIC_INDIC);
  add(PERSIAN);
  if (native && Array.from(native).length === 10) add(native);
  return map;
}

/** NFC, lowercase where the script has case, collapse whitespace, native digits to Western digits. */
export function normalize(text: string, language: LanguageConfig | null): string {
  const map = digitMap(language?.nativeDigits);
  const digits = Array.from(text.normalize("NFC"), (ch) => map.get(ch) ?? ch).join("");
  return digits.toLowerCase().replace(/\s+/gu, " ").trim();
}

/** Words: runs of letters, combining marks, digits and joiners (ZWJ/ZWNJ stay inside Indic words). */
export function tokenize(normalized: string): string[] {
  return normalized.match(/[\p{L}\p{M}\p{N}‌‍]+/gu) ?? [];
}

/**
 * How a target-language term may match a candidate word.
 * - "exact": the word must equal the term's word (used for negation markers everywhere, and for every term in Latin script).
 * - "prefix": the last word of the term may carry an inflectional ending (e.g. Bengali case endings). Used for presence checks
 *   in non-Latin scripts; a wrong match here can only make a presence check pass, never hide a dropped negation.
 */
export type MatchMode = "exact" | "prefix";

export function presenceMode(language: LanguageConfig | null): MatchMode {
  return !language || language.script === "Latin" ? "exact" : "prefix";
}

function tokenMatches(word: string, termWord: string, last: boolean, mode: MatchMode): boolean {
  if (word === termWord) return true;
  return mode === "prefix" && last && word.startsWith(termWord);
}

/** Non-overlapping occurrences of any of the terms (as word sequences) in the candidate words. Longer terms are tried first. */
export function countTermMatches(words: string[], terms: string[], language: LanguageConfig | null, mode: MatchMode): number {
  const termWords = terms
    .map((t) => tokenize(normalize(t, language)))
    .filter((t) => t.length > 0)
    .sort((a, b) => b.length - a.length);
  let count = 0;
  let i = 0;
  while (i < words.length) {
    let matched = 0;
    for (const tw of termWords) {
      if (i + tw.length > words.length) continue;
      if (tw.every((w, k) => tokenMatches(words[i + k]!, w, k === tw.length - 1, mode))) {
        matched = tw.length;
        break;
      }
    }
    if (matched > 0) {
      count += 1;
      i += matched;
    } else {
      i += 1;
    }
  }
  return count;
}

export function containsAnyTerm(words: string[], terms: string[], language: LanguageConfig | null, mode: MatchMode): boolean {
  return countTermMatches(words, terms, language, mode) > 0;
}

/** First term (of the given list) that occurs in the candidate, for error messages. */
export function firstMatchingTerm(words: string[], terms: string[], language: LanguageConfig | null, mode: MatchMode): string | null {
  return terms.find((t) => containsAnyTerm(words, [t], language, mode)) ?? null;
}

export interface Span {
  start: number;
  end: number;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Case-insensitive whole-word occurrences of an English phrase in English source text. */
export function englishSpans(source: string, phrase: string): Span[] {
  const p = phrase.trim();
  if (!p) return [];
  const re = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(p).replace(/\s+/g, "\\s+")}(?![\\p{L}\\p{N}])`, "giu");
  const out: Span[] = [];
  for (const m of source.matchAll(re)) out.push({ start: m.index, end: m.index + m[0].length });
  return out;
}

export function englishMentions(source: string, phrases: string[]): boolean {
  return phrases.some((p) => englishSpans(source, p).length > 0);
}

/**
 * Which keyed items are triggered by the English source, longest phrase first, without overlaps.
 * "flash flood" claims its span, so the shorter "flood" inside it does not also trigger.
 */
export function triggeredKeys<T>(source: string, items: T[], phrasesOf: (item: T) => string[]): Map<T, string> {
  const candidates: { item: T; phrase: string; span: Span }[] = [];
  for (const item of items) {
    for (const phrase of phrasesOf(item)) {
      for (const span of englishSpans(source, phrase)) candidates.push({ item, phrase, span });
    }
  }
  candidates.sort((a, b) => b.span.end - b.span.start - (a.span.end - a.span.start) || a.span.start - b.span.start);
  const taken: Span[] = [];
  const out = new Map<T, string>();
  for (const c of candidates) {
    if (taken.some((t) => c.span.start < t.end && t.start < c.span.end)) continue;
    taken.push(c.span);
    if (!out.has(c.item)) out.set(c.item, source.slice(c.span.start, c.span.end));
  }
  return out;
}
