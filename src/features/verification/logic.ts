import type { AlertFacts, CheckLayer, CheckResult, CheckStatus, Glossary, LanguageConfig } from "@/contracts";
import { applyCorruption, type CorruptionResult } from "@/core/harness/corrupt";

export const LAYER_ORDER: CheckLayer[] = ["source", "rule", "model", "export"];

export const LAYER_LABEL: Record<CheckLayer, string> = {
  source: "Source",
  rule: "Rules (no AI)",
  model: "AI check (separate model, never saw the original)",
  export: "Export",
};

export const STATUS_WORD: Record<CheckStatus, string> = {
  pass: "Passed",
  fail: "Failed",
  warn: "Warning",
  skip: "Skipped",
};

export function groupChecks(checks: CheckResult[]): { layer: CheckLayer; label: string; checks: CheckResult[] }[] {
  return LAYER_ORDER.map((layer) => ({ layer, label: LAYER_LABEL[layer], checks: checks.filter((c) => c.layer === layer) })).filter(
    (g) => g.checks.length > 0,
  );
}

const norm = (s: string) => s.trim().toLocaleLowerCase();

/**
 * Facts in the back-translation that do not match the source facts: places, directions, times,
 * numbers, and actions whose wording or negation changed. These get highlighted (spec 16.5.3).
 */
export function mismatchedBackFacts(source: AlertFacts | null, back: AlertFacts | null): string[] {
  if (!source || !back) return [];
  const out = new Set<string>();
  const missingFrom = (list: string[], from: string[]) => {
    const have = new Set(from.map(norm));
    for (const x of list) if (x.trim() && !have.has(norm(x))) out.add(x);
  };
  missingFrom(back.locations, source.locations);
  missingFrom(back.directions, source.directions);
  missingFrom(back.times, source.times);
  missingFrom(back.numbers, source.numbers);
  if (norm(back.hazard) !== norm(source.hazard) && back.hazard.trim()) out.add(back.hazard);
  const key = (a: AlertFacts["actions"][number]) => `${norm(a.verb)}|${norm(a.object ?? "")}`;
  const src = new Map(source.actions.map((a) => [key(a), a]));
  for (const a of back.actions) {
    const match = src.get(key(a));
    if (!match || match.negated !== a.negated) {
      out.add(a.object ? `${a.verb} ${a.object}` : a.verb);
      if (a.object) out.add(a.object);
    }
  }
  return [...out];
}

export interface Segment {
  text: string;
  mark: boolean;
}

/** Split text into marked and unmarked runs; longest terms win; case-insensitive. */
export function highlight(text: string, terms: string[]): Segment[] {
  const usable = [...new Set(terms.filter((t) => t.trim()))].sort((a, b) => b.length - a.length);
  if (usable.length === 0 || !text) return [{ text, mark: false }];
  const re = new RegExp(usable.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "giu");
  const segs: Segment[] = [];
  let last = 0;
  for (const m of text.matchAll(re)) {
    const i = m.index ?? 0;
    if (i > last) segs.push({ text: text.slice(last, i), mark: false });
    segs.push({ text: m[0], mark: true });
    last = i + m[0].length;
  }
  if (last < text.length) segs.push({ text: text.slice(last), mark: false });
  return segs;
}

/** Naive-vs-verified seed: remove_negation, falling back to reverse_direction (spec B-007 step 3). */
export function seedNaiveError(
  text: string,
  language: LanguageConfig,
  glossary: Glossary | null,
  sourceFacts: AlertFacts | null,
): (CorruptionResult & { type: "remove_negation" | "reverse_direction" }) | null {
  const ctx = {
    language,
    glossary,
    sourceFacts: sourceFacts ?? { hazard: "", locations: [], actions: [], directions: [], times: [], numbers: [] },
    otherCleanTexts: [],
    seed: 1,
  };
  for (const type of ["remove_negation", "reverse_direction"] as const) {
    const r = applyCorruption(text, type, ctx);
    if (r.applied) return { ...r, type };
  }
  return null;
}
