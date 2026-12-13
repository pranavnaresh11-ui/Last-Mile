// Deterministic rule checks (BUILD_SPEC 11.3, task A-008). No AI. Pure and isomorphic.
// Every check returns a CheckResult with a plain-language reason, also when it passes.
import type { CheckId, CheckResult, CheckStatus, Format, LanguageConfig } from "@/contracts";
import { sourcedEntries, acceptedRenderings } from "@/core/glossary";
import { countText, getFormatLimit, truncateToLimit } from "@/core/limits";
import { countyCover } from "./counties";
import type { ContentBundle, GateInput } from "./types";
import {
  containsAnyTerm,
  countTermMatches,
  englishMentions,
  englishSpans,
  firstMatchingTerm,
  normalize,
  presenceMode,
  tokenize,
  triggeredKeys,
} from "./text";
import { clockForms, containsClock, parseTimes, uses24HourForm } from "./times";

export const CHECK_LABELS: Record<CheckId, string> = {
  source_has_instruction: "Original has an action",
  char_limit: "Fits the limit",
  encoding: "Safe characters",
  script: "Right writing system",
  numbers: "Numbers match",
  times: "Times match",
  location: "Places kept",
  negation_marker: '"Do not" kept',
  polarity: "Directions not flipped",
  hazard_term: "Hazard named",
  must_preserve: "Required items kept",
  glossary: "Approved terms",
  back_translation: "Back-translation",
  fact_protective_action: "Protective action kept",
  fact_negation: "Negation kept (meaning)",
  fact_direction: "Direction kept (meaning)",
  fact_location: "Places kept (meaning)",
  fact_hazard: "Hazard kept (meaning)",
  fact_time: "Times kept (meaning)",
  fact_numbers: "Numbers kept (meaning)",
  no_added_instruction: "No added instructions",
  alert_current: "Alert still current",
};

export const FORMAT_LABELS: Record<Format, string> = {
  wea360: "a 360-character phone alert",
  wea90: "a 90-character legacy phone alert",
  sms: "a 2-segment text message",
  radio: "a 30-second radio script",
  flyer: "a one-page flyer",
};

function check(id: CheckId, status: CheckStatus, reason: string, detail?: Record<string, unknown>): CheckResult {
  return { id, layer: "rule", status, label: CHECK_LABELS[id], reason, ...(detail ? { detail } : {}) };
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** "The number ... is" for one item, "All 3 numbers ... are" for more. */
const allOf = (n: number, one: string, rest: string, verb: [string, string] = ["is", "are"]) =>
  n === 1 ? `The ${one} ${rest.replace("{v}", verb[0])}` : `All ${plural(n, one)} ${rest.replace("{v}", verb[1])}`;

// ---------- char_limit ----------
function charLimit(input: GateInput): CheckResult {
  const c = countText(input.candidateText, input.format);
  const { limit } = getFormatLimit(input.format);
  const label = FORMAT_LABELS[input.format];
  const unit = c.unit === "characters" ? "characters" : c.unit === "segments" ? "SMS segments" : "seconds (estimated)";
  if (c.overBy === 0) {
    return check("char_limit", "pass", `This text is ${c.measured} ${unit}; the limit for ${label} is ${limit}.`, { ...c });
  }
  const { cut } = truncateToLimit(input.candidateText, input.format);
  return check(
    "char_limit",
    "fail",
    `This text is ${c.measured} ${unit}; the limit for ${label} is ${limit}. A phone would cut off: "${cut}".`,
    { ...c, cut },
  );
}

// ---------- encoding ----------
const JOINER_SCRIPTS = new Set([
  "Bengali", "Devanagari", "Gujarati", "Gurmukhi", "Oriya", "Tamil", "Telugu", "Kannada", "Malayalam", "Sinhala", "Arabic",
]);

function encoding(input: GateInput, language: LanguageConfig | null): CheckResult {
  const text = input.candidateText;
  const allowJoiners = language ? JOINER_SCRIPTS.has(language.script) : false;
  let pos = 0;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    let bad: string | null = null;
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = text.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        i += 1;
        pos += 1;
        continue;
      }
      bad = "an unpaired surrogate";
    } else if (code >= 0xdc00 && code <= 0xdfff) bad = "an unpaired surrogate";
    else if ((code < 0x20 && code !== 0x0a) || (code >= 0x7f && code <= 0x9f)) bad = "a control character";
    else if (code === 0x200b || code === 0xfeff || code === 0x2060) bad = "a zero-width character";
    else if ((code === 0x200c || code === 0x200d) && !allowJoiners) bad = "a zero-width joiner";
    else if (code === 0xfffd) bad = "a replacement character (broken text)";
    if (bad) {
      return check("encoding", "fail", `Contains a hidden or broken character at position ${pos + 1} (${bad}).`, {
        position: pos + 1,
        codePoint: `U+${code.toString(16).toUpperCase().padStart(4, "0")}`,
      });
    }
    pos += 1;
  }
  const c = countText(text, input.format);
  if (c.encoding === "UCS2") {
    return check(
      "encoding",
      "warn",
      "No hidden or broken characters. This text needs UCS-2 encoding, which lowers SMS capacity (70 characters per segment instead of 160).",
      { encoding: "UCS2", joinersAllowed: allowJoiners },
    );
  }
  return check("encoding", "pass", "No hidden or broken characters; plain GSM-7 text.", { encoding: "GSM7" });
}

// ---------- script ----------
function script(input: GateInput, language: LanguageConfig | null): CheckResult {
  if (!language) return check("script", "skip", "No language settings yet, so the writing system was not checked.");
  let scriptRe: RegExp;
  try {
    scriptRe = new RegExp(`\\p{Script=${language.script}}`, "u");
  } catch {
    return check("script", "skip", `The language settings name an unknown script ("${language.script}").`);
  }
  const sourceWords = new Set(tokenize(normalize(input.source.text, null)));
  const words = tokenize(normalize(input.candidateText, language));
  let letters = 0;
  let matching = 0;
  for (const w of words) {
    const isLatin = /^[\p{Script=Latin}\p{N}\p{M}]+$/u.test(w);
    if (language.script !== "Latin" && isLatin && sourceWords.has(w)) continue; // place names, agencies, URLs kept from the source
    for (const ch of w) {
      if (!/\p{L}/u.test(ch)) continue;
      letters += 1;
      if (scriptRe.test(ch)) matching += 1;
    }
  }
  if (language.code === "fa" && /[يك]/u.test(input.candidateText)) {
    return check("script", "fail", "Uses Arabic letters (ي or ك) where Persian ی or ک are expected.");
  }
  if (letters === 0) return check("script", "warn", "No letters found to check the writing system.", { letters });
  const share = matching / letters;
  const pct = Math.round(share * 100);
  if (share < 0.6) {
    return check("script", "fail", `Most of this text is not in ${language.script} script (${pct}% of letters are).`, { share, letters });
  }
  if (letters < 5) {
    return check("script", "warn", `Too few letters (${letters}) to be sure of the writing system.`, { share, letters });
  }
  return check("script", "pass", `${pct}% of letters are in ${language.script} script.`, { share, letters });
}

// ---------- numbers ----------
function sourceNumbers(input: GateInput): string[] {
  if (input.source.facts) return input.source.facts.numbers;
  return input.source.text.match(/\d+(:\d{2})?/g) ?? [];
}

function numbers(input: GateInput, language: LanguageConfig | null): CheckResult {
  const nums = [...new Set(sourceNumbers(input).map((n) => normalize(n, null)).filter((n) => /\d/.test(n)))];
  if (nums.length === 0) return check("numbers", "pass", "The original has no numbers.");
  const cand = normalize(input.candidateText, language);
  const times = parseTimes(input.source.text);
  const missing: string[] = [];
  for (const n of nums) {
    const digits = n.replace(/\D/g, "");
    // A number that is a clock time accepts the same 12-hour and 24-hour forms as the times check.
    const asTime = times.find((t) => t.raw.replace(/\D/g, "") === digits);
    const found = asTime ? containsClock(cand, clockForms(asTime)) : new RegExp(`(?<![\\d:])${n}(?![\\d]|:\\d)`).test(cand);
    if (!found) missing.push(n);
  }
  if (missing.length > 0) {
    return check("numbers", "fail", `The number ${missing[0]} from the original is missing or changed.`, { missing, expected: nums });
  }
  // A changed number can hide behind a second copy of the original ("9-1-1 ... 9-1-1" -> "10-1-1 ... 9-1-1"):
  // every number in the candidate must come from the original (directly or as a form of one of its times).
  const extra = extraNumber(cand, input.source.text, nums, times);
  if (extra) {
    return check("numbers", "fail", `The number ${extra} is not in the original.`, { extra, expected: nums });
  }
  return check("numbers", "pass", allOf(nums.length, "number", "from the original {v} present."), { expected: nums });
}

const NUMBER_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];

function extraNumber(normalizedCandidate: string, sourceText: string, nums: string[], times: ReturnType<typeof parseTimes>): string | null {
  const allowed = new Set<string>();
  const addParts = (v: string) => {
    allowed.add(v);
    for (const part of v.split(/[^\d]+/)) if (part) allowed.add(String(Number(part)));
  };
  for (const n of nums) addParts(n);
  for (const n of normalize(sourceText, null).match(/\d+/g) ?? []) addParts(n);
  for (const t of times) for (const f of clockForms(t)) addParts(f);
  // Official translations write English number words as digits ("near zero visibility" -> "xuống 0").
  const lower = sourceText.toLowerCase();
  NUMBER_WORDS.forEach((w, i) => {
    if (new RegExp(`(?<![\\p{L}])${w}(?![\\p{L}])`, "u").test(lower)) allowed.add(String(i));
  });
  for (const tok of normalizedCandidate.match(/\d+(?:[:.h]\d{2})?/g) ?? []) {
    if (allowed.has(tok) || allowed.has(String(Number(tok)))) continue;
    if (tok.split(/[^\d]+/).every((p) => p === "" || allowed.has(String(Number(p))))) continue;
    return tok;
  }
  return null;
}

// ---------- times ----------
function times(input: GateInput, language: LanguageConfig | null): CheckResult {
  const list = parseTimes(input.source.text);
  if (list.length === 0) return check("times", "pass", "The original has no clock times.");
  const cand = normalize(input.candidateText, language);
  const words = tokenize(cand);
  const mode = presenceMode(language);
  const needsMarker = list.some((t) => t.meridiem !== null);
  for (const t of list) {
    if (!containsClock(cand, clockForms(t))) {
      return check("times", "fail", `The time ${t.raw.trim()} is missing or changed.`, { time: t.raw.trim() });
    }
    if (t.meridiem && language?.amPm) {
      const right = t.meridiem === "pm" ? language.amPm.pm : language.amPm.am;
      const wrong = t.meridiem === "pm" ? language.amPm.am : language.amPm.pm;
      const hasRight = containsAnyTerm(words, right, language, mode);
      const hasWrong = containsAnyTerm(words, wrong, language, mode);
      const plainAm = t.meridiem === "am" && t.hour12 === t.hour24;
      const ok = (hasRight && !(hasWrong && !hasRight)) || uses24HourForm(cand, t) || (plainAm && !hasWrong);
      if (!ok) {
        return check("times", "fail", `The time ${t.raw.trim()} is missing or changed (${t.meridiem.toUpperCase()} is not shown).`, {
          time: t.raw.trim(),
        });
      }
    }
  }
  if (needsMarker && !language?.amPm) {
    return check("times", "warn", "AM/PM words not yet sourced for this language.", { times: list.map((t) => t.raw.trim()) });
  }
  return check("times", "pass", allOf(list.length, "time", "from the original {v} present."), { times: list.map((t) => t.raw.trim()) });
}

// ---------- location ----------
const PLACE_SUFFIX = "County|Counties|Parish|Borough|City|Township|Town|Village|Island|Beach|Airport|Bridge|Metro";
const PLACE_RE = new RegExp(`\\b(?:[A-Z][\\w.'-]*\\s+){1,3}(?:${PLACE_SUFFIX})(?:\\s+(?:${PLACE_SUFFIX}))?\\b`, "g");
const NOT_PLACE_START = /^(?:Flash|Flood|Warning|Emergency|Tornado|Severe|Thunderstorm|Hurricane|Storm|The|This|For|In|A|An|National|Weather|Service)\s+/i;

/** Place names from source facts, or (without facts) capitalized names ending in County, City, Borough and similar. */
export function sourceLocations(input: GateInput): string[] {
  if (input.source.facts) return input.source.facts.locations;
  const out = new Set<string>();
  for (const m of input.source.text.matchAll(PLACE_RE)) {
    let name = m[0];
    while (NOT_PLACE_START.test(name)) name = name.replace(NOT_PLACE_START, "");
    if (new RegExp(`^(?:${PLACE_SUFFIX})$`).test(name)) continue;
    out.add(name.trim());
  }
  return [...out];
}

function location(input: GateInput): CheckResult {
  const locs = sourceLocations(input);
  if (locs.length === 0) return check("location", "skip", "No place names were found in the original.");
  const cand = input.candidateText.normalize("NFC").toLowerCase().replace(/\s+/g, " ");
  const missing = locs.filter((l) => !cand.includes(l.normalize("NFC").toLowerCase().replace(/\s+/g, " ")));
  if (missing.length > 0) {
    const cover = countyCover(input.candidateText, input.source.area);
    if (cover?.ok) {
      return check("location", "pass", `All ${cover.matched.length} affected counties are listed: ${cover.matched.join(", ")}.`, {
        expected: locs,
        counties: cover.matched,
      });
    }
    return check("location", "fail", `The place "${missing[0]}" from the original is missing.`, { missing, expected: locs });
  }
  return check("location", "pass", allOf(locs.length, "place name", `from the original {v} kept: ${locs.join(", ")}.`), {
    expected: locs,
  });
}

// ---------- negation_marker ----------
const NEGATION_CUES = ["do not", "don't", "never", "avoid", "stay away"];

interface Negated {
  verb: string;
  object: string | null;
}

function negatedActions(input: GateInput): Negated[] {
  if (input.source.facts) return input.source.facts.actions.filter((a) => a.negated).map((a) => ({ verb: a.verb, object: a.object }));
  const out: Negated[] = [];
  const src = input.source.text;
  const spans = NEGATION_CUES.flatMap((cue) => englishSpans(src, cue).map((s) => ({ ...s, cue })));
  spans.sort((a, b) => a.start - b.start);
  let lastEnd = -1;
  for (const s of spans) {
    if (s.start < lastEnd) continue;
    lastEnd = s.end;
    const rest = src.slice(s.end).split(/[.!?;,\n]/)[0]!.trim();
    const [verb = "", ...obj] = rest.split(/\s+/);
    out.push(s.cue === "do not" || s.cue === "don't" || s.cue === "never" ? { verb, object: obj.join(" ") || null } : { verb: s.cue, object: rest || null });
  }
  return out;
}

function negationMarker(input: GateInput, language: LanguageConfig | null): { result: CheckResult; required: number } {
  const negs = negatedActions(input);
  const required = negs.length;
  if (required === 0) return { result: check("negation_marker", "pass", 'The original has no "do not" instruction.'), required };
  const markers = (language?.negationMarkers ?? []).map((m) => m.text);
  if (markers.length === 0) {
    return { result: check("negation_marker", "skip", "Negation words not yet sourced for this language."), required };
  }
  // Exact whole-word matching only: a negation marker inside a longer word never counts (see docs/decisions/A.md, A-008).
  const found = countTermMatches(tokenize(normalize(input.candidateText, language)), markers, language, "exact");
  if (found < required) {
    const first = negs[0]!;
    const what = [first.verb, first.object].filter(Boolean).join(" ").toUpperCase();
    return {
      result: check(
        "negation_marker",
        "fail",
        `The original says DO NOT ${what}; this text has ${found} negation word(s) and needs ${required}.`,
        { found, required },
      ),
      required,
    };
  }
  return {
    result: check("negation_marker", "pass", `The original has ${plural(required, '"do not" instruction')}; this text has ${found} negation word(s).`, {
      found,
      required,
    }),
    required,
  };
}

// ---------- polarity ----------
function polarity(input: GateInput, language: LanguageConfig | null): CheckResult {
  const pairs = language?.directionPairs ?? [];
  if (!language || pairs.length === 0) return check("polarity", "skip", "Direction words not yet sourced for this language.");
  const words = tokenize(normalize(input.candidateText, language));
  const mode = presenceMode(language);
  const checked: string[] = [];
  for (const pair of pairs) {
    const mentions = triggeredKeys(input.source.text, ["a", "b"] as const, (side) => pair[side].en);
    const hasA = mentions.has("a");
    const hasB = mentions.has("b");
    if (hasA === hasB) continue; // not mentioned, or both sides mentioned
    const [want, avoid] = hasA ? [pair.a, pair.b] : [pair.b, pair.a];
    const said = mentions.get(hasA ? "a" : "b")!;
    checked.push(pair.id);
    const opposite = firstMatchingTerm(words, avoid.target, language, mode);
    if (opposite) {
      return check("polarity", "fail", `The original says "${said}" but this text says the opposite ("${opposite}").`, { pair: pair.id });
    }
    if (!containsAnyTerm(words, want.target, language, mode)) {
      return check("polarity", "fail", `The original says "${said}" but this text does not say it (expected ${want.target.join(" or ")}).`, {
        pair: pair.id,
      });
    }
  }
  if (checked.length === 0) return check("polarity", "skip", "The original mentions no direction words.");
  return check("polarity", "pass", `${plural(checked.length, "direction")} kept: ${checked.join(", ")}.`, { checked });
}

// ---------- glossary-based checks ----------
function glossaryHits(input: GateInput, content: ContentBundle, categories: string[] | null) {
  const entries = sourcedEntries(content.glossary).filter((e) => !categories || categories.includes(e.category));
  const triggered = triggeredKeys(input.source.text, entries, (e) => e.en);
  const words = tokenize(normalize(input.candidateText, content.language));
  const mode = presenceMode(content.language);
  const missing: { key: string; en: string; target: string }[] = [];
  const present: string[] = [];
  const presentEntries: typeof entries = [];
  const missingEntries: { entry: (typeof entries)[number]; en: string }[] = [];
  for (const [entry, en] of triggered) {
    if (containsAnyTerm(words, acceptedRenderings(entry), content.language, mode)) {
      present.push(entry.key);
      presentEntries.push(entry);
    } else missingEntries.push({ entry, en });
  }
  for (const { entry, en } of missingEntries) {
    // A general hazard is named by a more specific hazard of the same family that IS present: the original's
    // "flooding" is covered by an approved "flash flood" term (the head noun "flood" is in "flash flood").
    if (entry.category === "hazard" && presentEntries.some((p) => p.category === "hazard" && p.en.some((t) => sameFamily(en, t.toLowerCase())))) {
      present.push(entry.key);
      continue;
    }
    missing.push({ key: entry.key, en, target: entry.target });
  }
  return { triggered: triggered.size, missing, present };
}

/** Same hazard family: the trigger's head noun ("flood" in "flash flooding") occurs in the lowercased text. */
export function sameFamily(trigger: string, lowerSource: string): boolean {
  const head = trigger.toLowerCase().trim().split(/\s+/).at(-1)?.replace(/(ing|s)$/, "");
  if (!head || head.length < 4) return false;
  return new RegExp(`(?<![\\p{L}])${head}(s|ing|ed)?(?![\\p{L}])`, "u").test(lowerSource);
}

/** A sourced hazard term whose hazard the original never mentions (e.g. "lũ quét" in a thunderstorm warning). */
function foreignHazard(input: GateInput, content: ContentBundle): { entry: string; target: string } | null {
  const src = input.source.text.toLowerCase();
  const words = tokenize(normalize(input.candidateText, content.language));
  const mode = presenceMode(content.language);
  for (const e of sourcedEntries(content.glossary).filter((x) => x.category === "hazard")) {
    if (e.en.some((t) => t && src.includes(t.toLowerCase()))) continue; // the original mentions this hazard
    // Same hazard family: the trigger's head noun is in the original ("damaging winds" vs "destructive winds").
    if (e.en.some((t) => sameFamily(t, src))) continue;
    if (containsAnyTerm(words, acceptedRenderings(e), content.language, mode)) return { entry: e.key, target: e.target };
  }
  return null;
}

function hazardTerm(input: GateInput, content: ContentBundle): CheckResult {
  const { triggered, missing, present } = glossaryHits(input, content, ["hazard"]);
  if (triggered === 0) return check("hazard_term", "skip", "No sourced hazard term matches the original.");
  if (missing.length > 0) {
    const m = missing[0]!;
    return check("hazard_term", "fail", `The hazard "${m.en}" is not named (${m.target} expected).`, { missing, present });
  }
  const foreign = foreignHazard(input, content);
  if (foreign) {
    return check("hazard_term", "fail", `This text names a different hazard (${foreign.target}) that the original does not mention.`, { foreign, present });
  }
  return check("hazard_term", "pass", `The hazard is named with the approved term.`, { present });
}

function glossary(input: GateInput, content: ContentBundle): CheckResult {
  if (!content.glossary) return check("glossary", "skip", "No glossary yet for this language.");
  const { triggered, missing, present } = glossaryHits(input, content, null);
  if (triggered === 0) return check("glossary", "skip", "No sourced glossary term matches the original.");
  if (missing.length > 0) {
    const m = missing[0]!;
    return check("glossary", "fail", `Expected the approved term "${m.target}" for "${m.en}". (${present.length} of ${triggered} terms used.)`, {
      missing,
      present,
    });
  }
  return check("glossary", "pass", allOf(triggered, "approved term", "{v} used.", ["is", "are"]), { present });
}

function mustPreserve(input: GateInput, content: ContentBundle, timesResult: CheckResult, negResult: CheckResult): CheckResult {
  const key = input.source.alertTypeKey;
  const items = key ? content.mustPreserve?.alertTypes[key] : undefined;
  if (!key || !items) return check("must_preserve", "skip", "No required-items list for this alert type yet.");
  const words = tokenize(normalize(input.candidateText, content.language));
  const mode = presenceMode(content.language);
  const missing: string[] = [];
  const kept: string[] = [];
  const skipped: { itemId: string; why: string }[] = [];
  for (const item of items) {
    if (item.requiredWhen === "sourceMentions" && !englishMentions(input.source.text, item.enTriggers ?? [])) continue;
    if (item.kind === "glossary") {
      const entry = content.glossary?.entries.find((e) => e.key === item.glossaryKey);
      if (!entry) {
        skipped.push({ itemId: item.itemId, why: "glossary entry missing" });
        continue;
      }
      if (entry.status !== "sourced") {
        skipped.push({ itemId: item.itemId, why: "glossary entry needs review" });
        continue;
      }
      (containsAnyTerm(words, acceptedRenderings(entry), content.language, mode) ? kept : missing).push(item.itemId);
    } else {
      const r = item.kind === "time" ? timesResult : negResult;
      if (r.status === "skip") skipped.push({ itemId: item.itemId, why: `${r.id} check skipped` });
      else (r.status === "fail" ? missing : kept).push(item.itemId);
    }
  }
  const label = key.replaceAll("_", " ");
  if (missing.length > 0) {
    return check("must_preserve", "fail", `Required for ${label}: ${missing[0]} is missing.`, { missing, kept, skipped });
  }
  if (kept.length === 0) return check("must_preserve", "skip", `No required items for ${label} could be checked.`, { skipped });
  return check("must_preserve", "pass", allOf(kept.length, "required item", `for ${label} {v} kept.`), { kept, skipped });
}

export function runRuleChecks(input: GateInput, content: ContentBundle): CheckResult[] {
  const language = content.language;
  const timesResult = times(input, language);
  const neg = negationMarker(input, language);
  return [
    charLimit(input),
    encoding(input, language),
    script(input, language),
    numbers(input, language),
    timesResult,
    location(input),
    neg.result,
    polarity(input, language),
    hazardTerm(input, content),
    mustPreserve(input, content, timesResult, neg.result),
    glossary(input, content),
  ];
}
