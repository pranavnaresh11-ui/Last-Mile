// Practice drills for languages WITHOUT an official FCC template (planned item P5, starting with Bengali).
// Built ONLY from repo content: content/glossary/<code>.json (status "sourced" entries only) and
// content/must-preserve.json (which alert types require each glossary term). No translation is invented:
// every option is the `target` of a real sourced glossary entry. Pure and isomorphic; deterministic per seed.
import type { Glossary, MustPreserve } from "@/contracts";

export const NON_FCC_DRILL_LABEL =
  "Practice drill, not native-reviewed. Built from our sourced glossary; not an official translation.";

export interface NonFccOption {
  label: string; // "A", "B", ...
  text: string; // target-language term, verbatim from the glossary
  glossaryKey: string;
  correct: boolean;
}

export interface NonFccQuestion {
  id: string;
  glossaryKey: string;
  category: string;
  /** English phrases from the glossary entry, e.g. ["flash flood", "flash flooding"]. */
  english: string[];
  /** Alert types (keys of content/must-preserve.json) that must preserve this term. Empty if none. */
  alertTypes: string[];
  options: NonFccOption[];
  answer: string; // the correct target term
  source: string; // citation URL from the glossary entry
}

/** Small seeded PRNG (mulberry32) so the same seed always gives the same drill. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: T[], rand: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** Glossary key -> alert types in must-preserve.json that require it. */
export function alertTypesByGlossaryKey(mustPreserve: MustPreserve | null): Map<string, string[]> {
  const out = new Map<string, string[]>();
  if (!mustPreserve) return out;
  for (const [alertType, items] of Object.entries(mustPreserve.alertTypes)) {
    for (const item of items) {
      if (item.kind !== "glossary" || !item.glossaryKey) continue;
      const list = out.get(item.glossaryKey) ?? [];
      if (!list.includes(alertType)) list.push(alertType);
      out.set(item.glossaryKey, list);
    }
  }
  return out;
}

/**
 * One multiple-choice question per sourced glossary entry. Must-preserve terms (those a real alert type
 * requires) come first. Distractors are other sourced entries' targets (same category preferred), never a
 * string equal to the correct term or one of its variants.
 */
export function buildNonFccDrill(
  glossary: Glossary | null,
  mustPreserve: MustPreserve | null,
  opts: { seed?: number; optionCount?: number } = {},
): NonFccQuestion[] {
  if (!glossary) return [];
  const seed = opts.seed ?? 1;
  const optionCount = Math.max(2, opts.optionCount ?? 4);
  const rand = seededRandom(seed);
  const sourced = glossary.entries.filter((e) => e.status === "sourced" && e.target.trim() !== "" && e.source);
  const byKey = alertTypesByGlossaryKey(mustPreserve);

  const ordered = [...sourced].sort((x, y) => {
    const px = byKey.has(x.key) ? 0 : 1;
    const py = byKey.has(y.key) ? 0 : 1;
    return px - py;
  });

  const questions: NonFccQuestion[] = [];
  for (const entry of ordered) {
    const excluded = new Set([entry.target, ...entry.variants]);
    const seen = new Set<string>();
    const pool = sourced.filter((e) => {
      if (e.key === entry.key || excluded.has(e.target) || seen.has(e.target)) return false;
      seen.add(e.target);
      return true;
    });
    const same = shuffle(
      pool.filter((e) => e.category === entry.category),
      rand,
    );
    const other = shuffle(
      pool.filter((e) => e.category !== entry.category),
      rand,
    );
    const distractors = [...same, ...other].slice(0, optionCount - 1);
    if (distractors.length === 0) continue;
    const opts2 = shuffle(
      [
        { text: entry.target, glossaryKey: entry.key, correct: true },
        ...distractors.map((d) => ({ text: d.target, glossaryKey: d.key, correct: false })),
      ],
      rand,
    );
    questions.push({
      id: `${glossary.code}-${entry.key}`,
      glossaryKey: entry.key,
      category: entry.category,
      english: entry.en,
      alertTypes: byKey.get(entry.key) ?? [],
      options: opts2.map((o, i) => ({ ...o, label: String.fromCharCode(65 + i) })),
      answer: entry.target,
      source: entry.source,
    });
  }
  return questions;
}
