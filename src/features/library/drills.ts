// "Keep the do not" drills (planned item "Preparedness library"). Built only from repo data:
// the official FCC human translation is the correct answer, and the wrong answer is the same text with
// its negation markers removed by the test harness's own seeded corruption (src/core/harness/corrupt.ts),
// using only the negation markers sourced in content/languages/<code>.json. Pure and isomorphic.
import type { LanguageConfig } from "@/contracts";
import type { FccTemplate } from "@/core/fcc/fill";
import { applyCorruption } from "@/core/harness/corrupt";
import { fallbackFacts, fccCleanItems } from "@/core/harness/cases";
import type { DrillOption, DrillQuestion } from "./drillScore";

export type { DrillOption, DrillQuestion } from "./drillScore";

/** English prohibitions to look for in the source. Only questions whose English really says "do not" are kept. */
const EN_NEGATION = /\b(?:do not|don['’]t|never|not|avoid)\b/gi;

export function englishNegations(text: string): string[] {
  return [...new Set([...text.matchAll(EN_NEGATION)].map((m) => m[0]))];
}

/**
 * One question per FCC alert type whose English text says "do not" (or "avoid", "never") and whose
 * translation loses something when the sourced negation markers are removed. Option order alternates
 * so the right answer is not always in the same place.
 */
export function buildNegationDrills(templates: FccTemplate[], language: LanguageConfig): DrillQuestion[] {
  const titles = new Map(templates.map((t) => [t.alertTypeKey, t.fccTitle]));
  const out: DrillQuestion[] = [];
  for (const item of fccCleanItems(templates, language.code)) {
    const neg = englishNegations(item.sourceText);
    if (neg.length === 0) continue;
    const r = applyCorruption(item.cleanText, "remove_negation", {
      language,
      glossary: null,
      sourceFacts: fallbackFacts(item),
      otherCleanTexts: [],
      seed: 1,
    });
    if (!r.applied || r.text === item.cleanText) continue;
    const clean: DrillOption = { label: "", text: item.cleanText, correct: true };
    const broken: DrillOption = { label: "", text: r.text, correct: false };
    const pair = out.length % 2 === 0 ? [broken, clean] : [clean, broken];
    out.push({
      id: item.id,
      alertTypeKey: item.alertTypeKey,
      fccTitle: titles.get(item.alertTypeKey) ?? item.alertTypeKey,
      languageCode: language.code,
      sourceText: item.sourceText,
      englishNegations: neg,
      options: [
        { ...pair[0]!, label: "A" },
        { ...pair[1]!, label: "B" },
      ],
      plantedError: r.description,
    });
  }
  return out;
}
