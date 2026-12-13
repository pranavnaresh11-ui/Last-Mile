// R-B-4: deterministic hazard equivalence (item 1) and per-fact match status (item 2). Pure and isomorphic.
// Linguistic data comes only from the sourced glossary (AGENTS.md rule 11): no synonym lists live here.
import type { AlertFacts, FactMatch, FactMatchStatus } from "@/contracts";
import { acceptedRenderings, sourcedEntries, type GlossaryEntry } from "@/core/glossary";
import type { ComparatorOutput } from "@/core/llm/schemas";
import { sameFamily } from "./rules";
import { firstMatchingTerm, normalize, presenceMode, tokenize } from "./text";
import { parseTimes, type SourceTime } from "./times";
import type { ContentBundle } from "./types";

/** Lowercase, NFC, punctuation dropped, whitespace collapsed. The "normalised string" of a fact. */
export function normFact(s: string): string {
  return s
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s]+/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();
}

// ---------- item 1: hazard ----------

/** Alert level words. They distinguish hazards: a flood watch is not a flood warning. */
const LEVELS = ["emergency", "warning", "watch", "advisory"] as const;
type Level = (typeof LEVELS)[number];
const isLevel = (w: string): w is Level => (LEVELS as readonly string[]).includes(w);

function splitHazard(h: string): { kind: string; levels: Level[] } {
  const words = normFact(h).split(" ").filter(Boolean);
  return { kind: words.filter((w) => !isLevel(w)).join(" "), levels: [...new Set(words.filter(isLevel))] };
}

export type HazardRule =
  | "exact"
  | "same_glossary_entry"
  | "family_more_specific"
  | "approved_term_in_text"
  | "different_level"
  | "different_hazard";

export interface HazardDecision {
  status: "pass" | "fail";
  rule: HazardRule;
  reason: string;
}

const resolve = (kind: string, entries: GlossaryEntry[]) => entries.find((e) => e.en.some((t) => normFact(t) === kind)) ?? null;
const familyOverlap = (a: GlossaryEntry, b: GlossaryEntry) =>
  a.en.some((t) => b.en.some((u) => sameFamily(t, u.toLowerCase()) || sameFamily(u, t.toLowerCase())));

/**
 * Settles fact_hazard without the model when the facts and the sourced glossary settle it; null defers to the
 * comparator. Pass: equal after normalisation, the same sourced glossary hazard entry, a more specific sourced
 * hazard of the same family (as in the hazard_term rule), or the text uses the approved term for the source
 * hazard and the back-translation names the same family. Fail: a different alert level (warning vs watch, a
 * dropped "emergency"), or two sourced hazards of different families (flood vs tornado).
 */
export function decideHazard(sourceHazard: string, backHazard: string, candidateText: string, content: ContentBundle): HazardDecision | null {
  const src = splitHazard(sourceHazard);
  const back = splitHazard(backHazard);
  if (!src.kind || !back.kind) return null;
  const s = sourceHazard.trim();
  const b = backHazard.trim();

  const lost = src.levels.find((l) => !back.levels.includes(l));
  if (lost) {
    const other = back.levels.filter((l) => !src.levels.includes(l));
    return {
      status: "fail",
      rule: "different_level",
      reason: other.length
        ? `The original is a ${lost} ("${s}") but the back-translation says ${other.join(" ")} ("${b}").`
        : `The back-translation drops the alert level "${lost}": the original says "${s}", the back-translation says "${b}".`,
    };
  }

  const entries = sourcedEntries(content.glossary).filter((e) => e.category === "hazard");
  const S = resolve(src.kind, entries);
  const B = resolve(back.kind, entries);
  if (src.kind !== back.kind && S && B && S.key !== B.key && !familyOverlap(S, B)) {
    return { status: "fail", rule: "different_hazard", reason: `The back-translation names a different hazard: "${b}" instead of "${s}".` };
  }

  // The back-translation adds a level word the original does not have ("emergency" -> "emergency warning"):
  // the facts do not settle it, so the comparator decides.
  if (back.levels.length !== src.levels.length) return null;

  if (src.kind === back.kind) {
    return { status: "pass", rule: "exact", reason: `The back-translation names the same hazard ("${b}"). Decided by an exact match, not by the model.` };
  }
  if (S && B && S.key === B.key) {
    return {
      status: "pass",
      rule: "same_glossary_entry",
      reason: `"${s}" and "${b}" are the same hazard in the sourced glossary. Decided by the glossary, not by the model.`,
    };
  }
  const srcWords = src.kind.split(" ").length;
  if (S && B && back.kind.split(" ").length > srcWords && sameFamily(src.kind, back.kind)) {
    return {
      status: "pass",
      rule: "family_more_specific",
      reason: `"${b}" is a more specific sourced hazard of the same family as "${s}". Decided by the glossary, not by the model.`,
    };
  }
  if (S && sameFamily(src.kind, back.kind)) {
    const words = tokenize(normalize(candidateText, content.language));
    const term = firstMatchingTerm(words, acceptedRenderings(S), content.language, presenceMode(content.language));
    if (term) {
      return {
        status: "pass",
        rule: "approved_term_in_text",
        reason: `The text uses the approved glossary term "${term}" for "${s}"; the back-translation "${b}" renders that term in other words. Decided by the glossary, not by the model.`,
      };
    }
  }
  return null;
}

// ---------- item 2: per-fact match status ----------

export interface FactMatchInputs {
  source: AlertFacts;
  back: AlertFacts;
  /** null when the comparator could not run. */
  comparator: ComparatorOutput | null;
  hazard: HazardDecision | null;
  /** Statuses of the deterministic rows (fact_negation, fact_time, fact_numbers). */
  negationOk: boolean;
  timeOk: boolean;
  numbersOk: boolean;
}

const words = (s: string) => new Set(normFact(s).split(" ").filter((w) => w.length > 2));
const overlap = (a: string, b: string) => {
  const bw = words(b);
  return [...words(a)].filter((w) => bw.has(w)).length;
};

/** Pairs each source item with a back item: exact first, then the best word overlap, then by order. */
function pairList(
  category: FactMatch["category"],
  src: string[],
  back: string[],
  accepted: (i: number) => boolean,
): FactMatch[] {
  const used = new Set<number>();
  const out: (FactMatch | null)[] = src.map((s) => {
    const n = normFact(s);
    const j = back.findIndex((b, k) => !used.has(k) && normFact(b) === n);
    if (j === -1) return null;
    used.add(j);
    return { category, source: s, back: back[j]!, status: "exact" };
  });
  const rest = src.map((_, i) => i).filter((i) => out[i] === null);
  const free = () => back.map((_, k) => k).filter((k) => !used.has(k));
  const byOrder = rest.length === free().length;
  for (const i of rest) {
    const s = src[i]!;
    let best = -1;
    let score = 0;
    for (const k of free()) {
      const o = overlap(s, back[k]!);
      if (o > score) [best, score] = [k, o];
    }
    if (best === -1 && byOrder) best = free()[0] ?? -1;
    if (best !== -1) used.add(best);
    const status: FactMatchStatus = accepted(i) ? "accepted_paraphrase" : "mismatch";
    out[i] = { category, source: s, back: best === -1 ? null : back[best]!, status };
  }
  return out as FactMatch[];
}

/** Same clock on the 24-hour scale: "1130 PM" = "11:30 PM" = "23:30", but "11:30 PM" is not a bare "11:30". */
const sameClock = (t: SourceTime, b: SourceTime) => t.minute === b.minute && t.hour24 === b.hour24;

/** "1130 PM EDT" and "until 11:30 PM EDT" carry the same clock times (times.ts parsing). */
function sameTimes(a: string, b: string): boolean {
  const ta = parseTimes(a);
  const tb = parseTimes(b);
  return ta.length > 0 && ta.length === tb.length && ta.every((t) => tb.some((x) => sameClock(t, x)));
}

const digits = (s: string) => s.replace(/\D/g, "");
const actionLabel = (a: AlertFacts["actions"][number]) => `${a.negated ? "do not " : ""}${[a.verb, a.object].filter(Boolean).join(" ")}`;

/** One entry per source fact: hazard, locations, actions, directions, times, numbers (in that order). */
export function computeFactMatches(x: FactMatchInputs): FactMatch[] {
  const { source, back, comparator } = x;
  const out: FactMatch[] = [];

  if (source.hazard.trim()) {
    const b = back.hazard.trim() || null;
    const exact = b !== null && normFact(source.hazard) === normFact(b);
    const accepted = x.hazard ? x.hazard.status === "pass" : Boolean(comparator?.hazard.match);
    out.push({ category: "hazard", source: source.hazard, back: b, status: exact ? "exact" : accepted ? "accepted_paraphrase" : "mismatch" });
  }

  out.push(...pairList("location", source.locations, back.locations, () => Boolean(comparator?.location.match)));

  const actionOk = Boolean(comparator?.protective_action.match);
  out.push(
    ...pairList(
      "action",
      source.actions.map(actionLabel),
      back.actions.map(actionLabel),
      (i) => actionOk && (!source.actions[i]!.negated || x.negationOk),
    ),
  );

  out.push(...pairList("direction", source.directions, back.directions, () => Boolean(comparator?.direction.match)));

  for (const t of source.times) {
    const n = normFact(t);
    const hit = back.times.find((b) => normFact(b) === n || sameTimes(t, b));
    if (hit !== undefined) out.push({ category: "time", source: t, back: hit, status: "exact" });
    else out.push({ category: "time", source: t, back: null, status: x.timeOk && parseTimes(t).length > 0 ? "accepted_paraphrase" : "mismatch" });
  }

  for (const num of source.numbers) {
    const d = digits(num);
    const hit = back.numbers.find((b) => normFact(b) === normFact(num) || (d.length > 0 && digits(b) === d));
    if (hit !== undefined) out.push({ category: "number", source: num, back: hit, status: "exact" });
    else out.push({ category: "number", source: num, back: null, status: x.numbersOk && d.length > 0 ? "accepted_paraphrase" : "mismatch" });
  }
  return out;
}
