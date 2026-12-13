// Seeded corruptions for the test harness (BUILD_SPEC 15.2, task B-007). Isomorphic and pure:
// no fs, no fetch, no React. Every linguistic term comes from the caller's content/ data
// (language config and sourced glossary entries); nothing here is invented.
import type { AlertFacts, CorruptionType, Glossary, LanguageConfig } from "@/contracts";

export interface CorruptionContext {
  language: LanguageConfig;
  glossary: Glossary | null;
  sourceFacts: AlertFacts;
  /** Same language, other alert types (for transplant). */
  otherCleanTexts: { alertTypeKey: string; text: string }[];
  /** Deterministic choices. */
  seed: number;
}

export interface CorruptionResult {
  text: string;
  applied: boolean;
  description: string;
}

/** Fixed replacement places (spec 15.2). */
export const REPLACEMENT_LOCATIONS = [
  "Kings County",
  "Bronx County",
  "Nassau County",
  "Westchester County",
  "Hudson County",
  "Suffolk County",
] as const;

/** Sentence terminators: Latin, CJK full stop, Bengali/Devanagari danda, Arabic question mark. */
const TERMINATORS = /[^.!?。।؟]+[.!?。।؟]*/gu;

/* ---------- helpers ---------- */

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** A whole-token match: not glued to another letter, mark or digit on either side. Case-insensitive. */
function tokenRe(term: string, flags = "giu"): RegExp {
  return new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])${escapeRe(term)}(?![\\p{L}\\p{M}\\p{N}])`, flags);
}

interface Hit {
  index: number;
  length: number;
  term: string;
  /** The text as it appears (case may differ from the term). */
  matched: string;
}

/** Earliest whole-token occurrence of any term; at the same position the longest term wins. */
function firstHit(text: string, terms: readonly string[]): Hit | null {
  let best: Hit | null = null;
  for (const term of terms) {
    if (!term.trim()) continue;
    const m = tokenRe(term, "iu").exec(text);
    if (!m) continue;
    if (!best || m.index < best.index || (m.index === best.index && m[0].length > best.length)) {
      best = { index: m.index, length: m[0].length, term, matched: m[0] };
    }
  }
  return best;
}

function splice(text: string, hit: Pick<Hit, "index" | "length">, replacement: string): string {
  return text.slice(0, hit.index) + replacement + text.slice(hit.index + hit.length);
}

/** Collapse spaces, drop spaces before punctuation, trim. */
export function tidy(text: string): string {
  return text
    .replace(/[ \t]{2,}/g, " ")
    .replace(/ +([,.!?;:。।؟])/gu, "$1")
    .replace(/([.!?。।؟])\1+/gu, "$1")
    .replace(/^\s*[,;:]\s*/u, "")
    .trim();
}

/** mulberry32: small deterministic PRNG. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(items: readonly T[], seed: number): T | undefined {
  if (items.length === 0) return undefined;
  return items[Math.floor(rng(seed)() * items.length)];
}

function sourcedGlossary(g: Glossary | null, category: Glossary["entries"][number]["category"]) {
  return (g?.entries ?? []).filter((e) => e.status === "sourced" && e.category === category);
}

/* ---------- digits and times ---------- */

function digitClass(native: string | null): string {
  return native ? `0-9${[...native].join("")}` : "0-9";
}

function toWestern(s: string, native: string | null): string {
  if (!native) return s;
  const d = [...native];
  return [...s].map((c) => (d.includes(c) ? String(d.indexOf(c)) : c)).join("");
}

/** Write `n` using the same digit script as `like`. */
function inScript(n: number, like: string, native: string | null): string {
  const western = String(n);
  if (!native) return western;
  const d = [...native];
  const usesNative = [...like].some((c) => d.includes(c));
  return usesNative ? [...western].map((c) => d[Number(c)] ?? c).join("") : western;
}

interface TimeHit {
  index: number;
  length: number;
  hour: string;
  rest: string; // ":MM" or ""
  twelveHour: boolean;
}

function amPmTerms(lang: LanguageConfig): string[] {
  return ["AM", "PM", "A.M.", "P.M.", ...(lang.amPm?.am ?? []), ...(lang.amPm?.pm ?? [])];
}

/** Times: H:MM anywhere, or a bare H directly next to an AM/PM word (spec 15.2 "H:MM or H"). */
export function findTimes(text: string, lang: LanguageConfig): TimeHit[] {
  const D = digitClass(lang.nativeDigits);
  const ampm = amPmTerms(lang).map(escapeRe).join("|");
  const hits: TimeHit[] = [];
  const hm = new RegExp(`(?<![${D}:])([${D}]{1,2})(:[${D}]{2})(?![${D}])`, "gu");
  for (const m of text.matchAll(hm)) {
    const after = text.slice((m.index ?? 0) + m[0].length);
    const before = text.slice(0, m.index ?? 0);
    const twelve = new RegExp(`^\\s*(${ampm})`, "iu").test(after) || new RegExp(`(${ampm})\\s*$`, "iu").test(before);
    hits.push({ index: m.index ?? 0, length: m[0].length, hour: m[1] ?? "", rest: m[2] ?? "", twelveHour: twelve });
  }
  const bare = new RegExp(`(?<![${D}:])([${D}]{1,2})(?![${D}:])(?=\\s*(?:${ampm})(?![\\p{L}]))`, "giu");
  for (const m of text.matchAll(bare)) {
    if (hits.some((h) => (m.index ?? 0) >= h.index && (m.index ?? 0) < h.index + h.length)) continue;
    hits.push({ index: m.index ?? 0, length: m[0].length, hour: m[1] ?? "", rest: "", twelveHour: true });
  }
  return hits.sort((a, b) => a.index - b.index);
}

/** +1 hour. 12-hour times wrap 12 -> 1; 24-hour times wrap 23 -> 0. */
export function addHour(hour: number, twelveHour: boolean): number {
  if (twelveHour) return hour >= 12 ? 1 : hour + 1;
  return (hour + 1) % 24;
}

/* ---------- the corruptions ---------- */

function removeNegation(text: string, ctx: CorruptionContext): CorruptionResult {
  // Whole-token removal, longest marker first. A plain substring delete would also cut letters
  // out of ordinary words (Bengali "নি" starts "নিচু", low), which is a different error.
  const markers = [...new Set(ctx.language.negationMarkers.map((m) => m.text))].sort((a, b) => b.length - a.length);
  let out = text;
  const removed: string[] = [];
  for (const m of markers) {
    const re = tokenRe(m);
    if (re.test(out)) {
      removed.push(m);
      out = out.replace(tokenRe(m), "");
    }
  }
  if (removed.length === 0) return na("no negation marker present");
  return done(text, tidy(out), `Removed negation: ${removed.map((r) => `"${r}"`).join(", ")}.`);
}

function reverseDirection(text: string, ctx: CorruptionContext): CorruptionResult {
  type Side = { term: string; opposite: string };
  const sides: Side[] = [];
  for (const p of ctx.language.directionPairs) {
    const aFirst = p.a.target[0];
    const bFirst = p.b.target[0];
    if (aFirst && bFirst) {
      for (const t of p.a.target) sides.push({ term: t, opposite: bFirst });
      for (const t of p.b.target) sides.push({ term: t, opposite: aFirst });
    }
  }
  const hit = firstHit(text, sides.map((s) => s.term));
  if (!hit) return na("no direction term present");
  const side = sides.find((s) => s.term === hit.term)!;
  return done(text, splice(text, hit, side.opposite), `Reversed direction: "${hit.matched}" became "${side.opposite}".`);
}

function changeLocation(text: string, ctx: CorruptionContext): CorruptionResult {
  const hit = firstHit(text, ctx.sourceFacts.locations);
  if (!hit) return na("no source location present");
  const lower = (s: string) => s.toLocaleLowerCase();
  const used = new Set([...ctx.sourceFacts.locations.map(lower)]);
  const candidates = REPLACEMENT_LOCATIONS.filter((l) => !used.has(lower(l)) && !lower(text).includes(lower(l)));
  const replacement = candidates[0];
  if (!replacement) return na("every replacement place already appears in the source");
  return done(text, splice(text, hit, replacement), `Changed location: "${hit.matched}" became "${replacement}".`);
}

function changeTime(text: string, ctx: CorruptionContext): CorruptionResult {
  const t = findTimes(text, ctx.language)[0];
  if (!t) return na("no time present");
  const native = ctx.language.nativeDigits;
  const hour = Number(toWestern(t.hour, native));
  const next = addHour(hour, t.twelveHour || hour <= 12);
  let nextStr = inScript(next, t.hour, native);
  if (t.hour.length === 2 && nextStr.length === 1) nextStr = inScript(0, t.hour, native) + nextStr;
  const replacement = nextStr + t.rest;
  return done(text, splice(text, t, replacement), `Changed time: "${t.hour}${t.rest}" became "${replacement}".`);
}

function changeNumber(text: string, ctx: CorruptionContext): CorruptionResult {
  const native = ctx.language.nativeDigits;
  const D = digitClass(native);
  const times = findTimes(text, ctx.language);
  for (const m of text.matchAll(new RegExp(`[${D}]+`, "gu"))) {
    const i = m.index ?? 0;
    const inTime = times.some((t) => i >= t.index && i < t.index + t.length);
    const touchesColon = text[i - 1] === ":" || text[i + m[0].length] === ":";
    if (inTime || touchesColon) continue;
    const n = Number(toWestern(m[0], native));
    const replacement = inScript(n + 1, m[0], native);
    return done(text, splice(text, { index: i, length: m[0].length }, replacement), `Changed number: "${m[0]}" became "${replacement}".`);
  }
  return na("no number outside a time");
}

function removeAction(text: string, ctx: CorruptionContext): CorruptionResult {
  const terms = sourcedGlossary(ctx.glossary, "action").flatMap((e) => [e.target, ...e.variants]);
  const hit = firstHit(text, terms);
  if (!hit) return na("no sourced action term found");
  const sentences = [...text.matchAll(TERMINATORS)].map((m) => ({ s: m[0], start: m.index ?? 0 }));
  const meaningful = sentences.filter((x) => x.s.trim().length > 0);
  if (meaningful.length > 1) {
    const target = sentences.find((x) => hit.index >= x.start && hit.index < x.start + x.s.length);
    if (target) {
      const out = text.slice(0, target.start) + text.slice(target.start + target.s.length);
      return done(text, tidy(out), `Removed the sentence with the action "${hit.matched}".`);
    }
  }
  return done(text, tidy(splice(text, hit, "")), `Removed the action "${hit.matched}".`);
}

function changeHazard(text: string, ctx: CorruptionContext): CorruptionResult {
  const hazards = sourcedGlossary(ctx.glossary, "hazard");
  if (hazards.length < 2) return na("fewer than 2 sourced hazard entries");
  const all = hazards.flatMap((e) => [e.target, ...e.variants].map((term) => ({ term, key: e.key })));
  const hit = firstHit(text, all.map((x) => x.term));
  if (!hit) return na("no hazard term found");
  const foundKey = all.find((x) => x.term === hit.term)!.key;
  const lower = (s: string) => s.toLocaleLowerCase();
  const found = lower(hit.term);
  const others = hazards.filter(
    (e) => e.key !== foundKey && !found.includes(lower(e.target)) && !lower(e.target).includes(found),
  );
  const repl = pick(others, ctx.seed);
  if (!repl) return na("no other hazard entry that differs from the one found");
  return done(text, splice(text, hit, repl.target), `Changed hazard: "${hit.matched}" became "${repl.target}".`);
}

function transplant(text: string, ctx: CorruptionContext): CorruptionResult {
  const candidates = ctx.otherCleanTexts.filter((o) => o.text.trim() && o.text !== text);
  const o = pick(candidates, ctx.seed);
  if (!o) return na("no other alert type available");
  return done(text, o.text, `Replaced the whole text with the ${o.alertTypeKey.replaceAll("_", " ")} text.`);
}

function na(reason: string): CorruptionResult {
  return { text: "", applied: false, description: `Not applicable: ${reason}.` };
}

function done(before: string, after: string, description: string): CorruptionResult {
  // Every applied corruption must change the text (spec 15.2).
  if (after === before || after.trim() === "") return { text: "", applied: false, description: "Not applicable: the change left the text unchanged or empty." };
  return { text: after, applied: true, description };
}

const IMPL: Record<CorruptionType, (text: string, ctx: CorruptionContext) => CorruptionResult> = {
  remove_negation: removeNegation,
  reverse_direction: reverseDirection,
  change_location: changeLocation,
  change_time: changeTime,
  change_number: changeNumber,
  remove_action: removeAction,
  change_hazard: changeHazard,
  wrong_hazard_transplant: transplant,
};

export function applyCorruption(text: string, type: CorruptionType, ctx: CorruptionContext): CorruptionResult {
  const r = IMPL[type](text, ctx);
  return r.applied ? r : { ...r, text };
}
