// SourceGuard: check the short English phone text against the full NWS warning BEFORE anything is translated.
// Rules only, no model. Pure and isomorphic (runs in the browser). Reuses the gate's English helpers read-only.
//
// Every protective action, hazard, place, time, number and "do not" in the short text must be supported by the
// full warning (headline + description + instruction). Key protective actions in the full instructions that the
// short text leaves out are flagged for review. Action and hazard phrases come only from the sourced English
// triggers in content/glossary (status "sourced"); SourceGuard does not use a word list of its own.
import type { AlertDetail, Glossary } from "@/contracts";
import type { FccTemplate } from "@/core/fcc/fill";
import { sourcedEntries } from "@/core/glossary";
import { countText } from "@/core/limits";
import { sourceLocations } from "@/core/gate/rules";
import { englishMentions, englishSpans, normalize, triggeredKeys, type Span } from "@/core/gate/text";
import { parseTimes, type SourceTime } from "@/core/gate/times";
import type { GateInput } from "@/core/gate/types";
import { officialTranslation } from "@/features/studio/officialTemplate";

export type SourceGuardCategory = "action" | "direction" | "hazard";

/** One concept with its English phrases, taken from the sourced glossary entries of every language. */
export interface SourceGuardTerm {
  key: string;
  category: SourceGuardCategory;
  en: string[];
}

export type SourceGuardCheckId =
  | "short_length"
  | "actions_supported"
  | "negations_supported"
  | "negations_not_dropped"
  | "hazards_supported"
  | "places_supported"
  | "times_supported"
  | "numbers_supported"
  | "key_actions_kept";

export type SourceGuardStatus = "pass" | "fail" | "warn" | "skip";

export interface SourceGuardCheck {
  id: SourceGuardCheckId;
  status: SourceGuardStatus;
  label: string;
  reason: string;
  /** The phrases the reason is about (unsupported, missing or found), for display. */
  items: string[];
}

export type SourceGuardOverall = "no_problems_found" | "needs_review" | "not_supported" | "no_input";

export interface SourceGuardResult {
  overall: SourceGuardOverall;
  checks: SourceGuardCheck[];
  /** Grapheme count of the short text (the unit phone alerts are limited in). */
  characters: number;
  termCount: number;
}

export const SOURCEGUARD_LABELS: Record<SourceGuardCheckId, string> = {
  short_length: "Fits a phone alert",
  actions_supported: "Actions in the full warning",
  negations_supported: '"Do not" in the full warning',
  negations_not_dropped: '"Do not" not dropped',
  hazards_supported: "Hazard in the full warning",
  places_supported: "Places in the full warning",
  times_supported: "Times in the full warning",
  numbers_supported: "Numbers in the full warning",
  key_actions_kept: "Key actions kept",
};

export const OVERALL_LABELS: Record<SourceGuardOverall, string> = {
  no_problems_found: "No problems found by SourceGuard's rules",
  needs_review: "Needs review",
  not_supported: "Not supported by the full warning",
  no_input: "Nothing to check yet",
};

const CATEGORIES = new Set<string>(["action", "direction", "hazard"]);

/** Merge the sourced English triggers of every glossary by entry key. needsReview entries are not used. */
export function termsFromGlossaries(glossaries: (Glossary | null | undefined)[]): SourceGuardTerm[] {
  const byKey = new Map<string, SourceGuardTerm>();
  for (const g of glossaries) {
    for (const e of sourcedEntries(g ?? null)) {
      if (!CATEGORIES.has(e.category)) continue;
      const en = e.en.map((s) => s.trim()).filter(Boolean);
      const cur = byKey.get(e.key);
      if (cur) {
        for (const p of en) if (!cur.en.some((x) => x.toLowerCase() === p.toLowerCase())) cur.en.push(p);
      } else byKey.set(e.key, { key: e.key, category: e.category as SourceGuardCategory, en: [...en] });
    }
  }
  return [...byKey.values()].sort((a, b) => a.key.localeCompare(b.key));
}

/** The full warning as one text: headline, description and instructions (each only once). */
export function fullWarningText(src: Pick<AlertDetail["sourceText"], "headline" | "description" | "instruction">): string {
  const parts = [src.headline, src.description, src.instruction].map((p) => p?.trim() ?? "").filter(Boolean);
  const flat = (t: string) => t.replace(/\s+/g, " ").toLowerCase();
  const out: string[] = [];
  for (const p of parts) if (!out.some((o) => flat(o).includes(flat(p)))) out.push(p);
  return out.join("\n\n");
}

export type ShortTextOrigin = "weaLong" | "weaShort" | "fcc_template" | "none" | "user";

export const SHORT_ORIGIN_LABELS: Record<ShortTextOrigin, string> = {
  weaLong: "The National Weather Service's own 360-character phone-alert text for this alert.",
  weaShort: "The National Weather Service's own 90-character phone-alert text for this alert.",
  fcc_template:
    "The FCC's official English phone-alert template for this alert type, filled with this alert's sender, area and end time (Eastern Time). This alert has no phone-alert text of its own.",
  none: "This alert has no phone-alert text and no FCC English template. Type or paste the short text you plan to send.",
  user: "Type or paste the short English phone text you plan to send.",
};

/** The short English phone text to check by default: the NWS's own, else the filled FCC English template, else empty. */
export function defaultShortText(
  alert: Pick<AlertDetail, "alertTypeKey" | "senderName" | "areaDesc" | "expires" | "sourceText">,
  enTemplates: FccTemplate[],
): { text: string; origin: ShortTextOrigin } {
  if (alert.sourceText.weaLong?.trim()) return { text: alert.sourceText.weaLong.trim(), origin: "weaLong" };
  if (alert.sourceText.weaShort?.trim()) return { text: alert.sourceText.weaShort.trim(), origin: "weaShort" };
  const fcc = officialTranslation(enTemplates, alert, "en");
  if (fcc) return { text: fcc.text, origin: "fcc_template" };
  return { text: "", origin: "none" };
}

// ---------- English negations ----------

const NEG_CUES = ["do not", "don't", "don’t", "never"];
const CLAUSE_END = /[.!?;,\n]/;

export interface NegatedClause {
  cue: string;
  /** Words after the cue up to the end of the clause, lowercased ("attempt to travel unless you are..."). */
  words: string[];
  /** The first word after the cue. */
  verb: string;
  span: Span;
}

/** "Do not X", "Don't X" and "Never X" clauses in English text, in order, without overlaps. */
export function negatedClauses(text: string): NegatedClause[] {
  const spans = NEG_CUES.flatMap((cue) => englishSpans(text, cue).map((s) => ({ ...s, cue })));
  spans.sort((a, b) => a.start - b.start || b.end - a.end);
  const out: NegatedClause[] = [];
  let lastEnd = -1;
  for (const s of spans) {
    if (s.start < lastEnd) continue;
    lastEnd = s.end;
    const rest = text.slice(s.end).split(CLAUSE_END)[0] ?? "";
    const words = rest.toLowerCase().match(/[\p{L}\p{N}'’]+/gu) ?? [];
    if (words.length === 0) continue;
    out.push({ cue: text.slice(s.start, s.end), words, verb: words[0]!, span: { start: s.start, end: s.end } });
  }
  return out;
}

const clauseText = (c: NegatedClause, n = 5) => `${c.cue.toLowerCase()} ${c.words.slice(0, n).join(" ")}${c.words.length > n ? "…" : ""}`;
const NEG_BEFORE = /(?:do\s+not|don['’]t|never)\s*$/iu;

// ---------- numbers ----------

function timeSpans(text: string, times: SourceTime[]): Span[] {
  const out: Span[] = [];
  for (const t of times) {
    const i = text.indexOf(t.raw);
    if (i >= 0) out.push({ start: i, end: i + t.raw.length });
  }
  return out;
}

/** Numbers in the text that are not part of a clock time ("3.5", "80", "9"). */
export function plainNumbers(text: string): string[] {
  const skip = timeSpans(text, parseTimes(text));
  const out = new Set<string>();
  for (const m of text.matchAll(/(?<![\p{L}\d.])\d+(?:\.\d+)?(?![\d])/gu)) {
    if (skip.some((s) => m.index >= s.start && m.index < s.end)) continue;
    out.add(m[0]);
  }
  return [...out];
}

// ---------- places ----------

/** "Bronx [NY], Kings [NY]" (NWS area lists) plus capitalized names ending in County, City, Borough and similar. */
export function shortPlaces(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(/([A-Z][\p{L}.'’()-]*(?:\s+[A-Z(][\p{L}.'’()-]*)*)\s*\[[A-Z]{2}\]/gu)) out.add(m[1]!.trim());
  const input = { source: { text, facts: null, alertTypeKey: null } } as unknown as GateInput;
  for (const p of sourceLocations(input)) out.add(p);
  return [...out];
}

// ---------- the checks ----------

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const quoteList = (xs: string[]) => xs.map((x) => `"${x}"`).join(", ");

function row(id: SourceGuardCheckId, status: SourceGuardStatus, reason: string, items: string[] = []): SourceGuardCheck {
  return { id, status, label: SOURCEGUARD_LABELS[id], reason, items };
}

function termCheck(
  id: SourceGuardCheckId,
  what: string,
  shortText: string,
  full: string,
  terms: SourceGuardTerm[],
): SourceGuardCheck {
  if (terms.length === 0) return row(id, "skip", `No sourced English ${what} phrases are available, so this was not checked.`);
  const found = triggeredKeys(shortText, terms, (t) => t.en);
  if (found.size === 0) return row(id, "skip", `The short text has no ${what} phrase SourceGuard knows (${plural(terms.length, "sourced concept")}).`);
  const unsupported = [...found].filter(([t]) => !englishMentions(full, t.en)).map(([, said]) => said);
  if (unsupported.length > 0) {
    return row(id, "fail", `The short text says ${quoteList(unsupported)}, but the full warning never says this.`, unsupported);
  }
  const said = [...found.values()];
  return row(id, "pass", `Every ${what} phrase in the short text is in the full warning: ${quoteList(said)}.`, said);
}

function negationsSupported(shortText: string, full: string): SourceGuardCheck {
  const shortNegs = negatedClauses(shortText);
  if (shortNegs.length === 0) return row("negations_supported", "pass", 'The short text has no "do not" instruction.');
  const fullNegs = negatedClauses(full);
  const unsupported = shortNegs.filter((s) => !fullNegs.some((f) => f.verb === s.verb));
  if (unsupported.length > 0) {
    const items = unsupported.map((c) => clauseText(c));
    return row(
      "negations_supported",
      "fail",
      `The short text says ${quoteList(items)}, but the full warning has no "do not" instruction with the word "${unsupported[0]!.verb}".`,
      items,
    );
  }
  const items = shortNegs.map((c) => clauseText(c));
  return row("negations_supported", "pass", `Every "do not" in the short text matches a "do not" in the full warning (same verb): ${quoteList(items)}.`, items);
}

/** A prohibition in the full warning whose words appear in the short text WITHOUT the "do not" in front of them. */
function negationsNotDropped(shortText: string, full: string): SourceGuardCheck {
  const fullNegs = negatedClauses(full);
  if (fullNegs.length === 0) return row("negations_not_dropped", "pass", 'The full warning has no "do not" instruction.');
  const dropped: string[] = [];
  for (const f of fullNegs) {
    const phrase = f.words.slice(0, 2).join(" ");
    for (const span of englishSpans(shortText, phrase)) {
      const before = shortText.slice(Math.max(0, span.start - 20), span.start);
      if (!NEG_BEFORE.test(before)) {
        dropped.push(`${f.cue.toLowerCase()} ${phrase}`);
        break;
      }
    }
  }
  if (dropped.length > 0) {
    return row(
      "negations_not_dropped",
      "fail",
      `The full warning says ${quoteList(dropped)}, but the short text uses the same words without "do not". The instruction is reversed.`,
      dropped,
    );
  }
  return row("negations_not_dropped", "pass", `None of the full warning's ${plural(fullNegs.length, '"do not" instruction')} appears in the short text without its "do not".`);
}

function placesSupported(shortText: string, full: string, areaDesc: string | null): SourceGuardCheck {
  const places = shortPlaces(shortText);
  if (places.length === 0) return row("places_supported", "skip", "No place names were found in the short text.");
  const support = `${full}\n${areaDesc ?? ""}`;
  const missing = places.filter((p) => englishSpans(support, p).length === 0);
  if (missing.length > 0) return row("places_supported", "fail", `The place ${quoteList(missing)} is not in the full warning.`, missing);
  return row("places_supported", "pass", `Every place name in the short text is in the full warning: ${places.join(", ")}.`, places);
}

function sameTime(a: SourceTime, b: SourceTime): boolean {
  if (a.minute !== b.minute) return false;
  if (a.meridiem && b.meridiem) return a.hour24 === b.hour24;
  return a.hour24 % 12 === b.hour24 % 12;
}

function timesSupported(shortText: string, full: string): SourceGuardCheck {
  const shortTimes = parseTimes(shortText);
  if (shortTimes.length === 0) return row("times_supported", "pass", "The short text has no clock times.");
  const fullTimes = parseTimes(full);
  const missing = shortTimes.filter((t) => !fullTimes.some((f) => sameTime(t, f))).map((t) => t.raw.trim());
  if (missing.length > 0) {
    const fullList = [...new Set(fullTimes.map((t) => t.raw.trim()))];
    const has = fullList.length > 0 ? ` The full warning's times are: ${fullList.slice(0, 6).join(", ")}.` : " The full warning has no clock times.";
    return row("times_supported", "fail", `The time ${quoteList(missing)} is not in the full warning.${has}`, missing);
  }
  const items = shortTimes.map((t) => t.raw.trim());
  return row("times_supported", "pass", `Every time in the short text is in the full warning: ${items.join(", ")}.`, items);
}

function numbersSupported(shortText: string, full: string): SourceGuardCheck {
  const nums = plainNumbers(shortText);
  if (nums.length === 0) return row("numbers_supported", "pass", "The short text has no other numbers.");
  const fullNums = new Set(plainNumbers(normalize(full, null)).concat(full.match(/\d+(?:\.\d+)?/g) ?? []));
  const missing = nums.filter((n) => !fullNums.has(n));
  if (missing.length > 0) return row("numbers_supported", "fail", `The number ${quoteList(missing)} is not in the full warning.`, missing);
  return row("numbers_supported", "pass", `Every number in the short text is in the full warning: ${nums.join(", ")}.`, nums);
}

/** Protective actions (and "do not" instructions) in the full instructions that the short text leaves out. */
function keyActionsKept(shortText: string, instructions: string, actionTerms: SourceGuardTerm[]): SourceGuardCheck {
  const inFull = triggeredKeys(instructions, actionTerms, (t) => t.en);
  const fullNegs = negatedClauses(instructions);
  if (inFull.size === 0 && fullNegs.length === 0) {
    return row("key_actions_kept", "skip", "SourceGuard found no sourced protective-action phrase and no \"do not\" in the full instructions.");
  }
  const missing: string[] = [];
  for (const [t, said] of inFull) if (!englishMentions(shortText, t.en)) missing.push(said);
  const shortNegs = negatedClauses(shortText);
  for (const f of fullNegs) {
    if (shortNegs.some((s) => s.verb === f.verb)) continue;
    const text = clauseText(f, 4);
    if (!missing.some((m) => text.toLowerCase().includes(m.toLowerCase()) || m.toLowerCase().includes(f.verb))) missing.push(text);
  }
  if (missing.length > 0) {
    return row(
      "key_actions_kept",
      "warn",
      `The full instructions also say ${quoteList(missing)}, which the short text leaves out. A person should decide whether the short text needs it.`,
      missing,
    );
  }
  const kept = [...inFull.values()];
  return row("key_actions_kept", "pass", `The short text keeps every protective action SourceGuard found in the full instructions${kept.length ? `: ${quoteList(kept)}` : ""}.`, kept);
}

function shortLength(shortText: string): { check: SourceGuardCheck; characters: number } {
  const c = countText(shortText, "wea360");
  const characters = c.graphemes;
  if (characters > 360) {
    return { characters, check: row("short_length", "warn", `The short text is ${characters} characters; a 360-character phone alert would cut it off.`) };
  }
  const note = characters > 90 ? " It is longer than the 90-character legacy limit." : " It also fits the 90-character legacy limit.";
  return { characters, check: row("short_length", "pass", `The short text is ${characters} characters; it fits a 360-character phone alert.${note}`) };
}

export interface SourceGuardInput {
  shortText: string;
  /** Headline + description + instructions (see fullWarningText). */
  fullText: string;
  /** The instructions part alone, used to find key actions the short text leaves out. Falls back to fullText. */
  instructions?: string | null;
  areaDesc?: string | null;
  terms: SourceGuardTerm[];
}

export function runSourceGuard(input: SourceGuardInput): SourceGuardResult {
  const shortText = input.shortText.normalize("NFC").trim();
  const full = input.fullText.normalize("NFC").trim();
  const termCount = input.terms.length;
  if (!shortText || !full) return { overall: "no_input", checks: [], characters: shortText ? countText(shortText, "wea360").graphemes : 0, termCount };
  const actionTerms = input.terms.filter((t) => t.category === "action" || t.category === "direction");
  const hazardTerms = input.terms.filter((t) => t.category === "hazard");
  const instructions = input.instructions?.normalize("NFC").trim() || full;
  const len = shortLength(shortText);
  const checks = [
    len.check,
    termCheck("actions_supported", "protective-action", shortText, full, actionTerms),
    negationsSupported(shortText, full),
    negationsNotDropped(shortText, full),
    termCheck("hazards_supported", "hazard", shortText, full, hazardTerms),
    placesSupported(shortText, full, input.areaDesc ?? null),
    timesSupported(shortText, full),
    numbersSupported(shortText, full),
    keyActionsKept(shortText, instructions, actionTerms),
  ];
  const overall: SourceGuardOverall = checks.some((c) => c.status === "fail")
    ? "not_supported"
    : checks.some((c) => c.status === "warn")
      ? "needs_review"
      : "no_problems_found";
  return { overall, checks, characters: len.characters, termCount };
}
