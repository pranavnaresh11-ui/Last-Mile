// Harness case sets (BUILD_SPEC 15.3, task B-009). Pure: no fs, no network. Every text comes from
// the caller (FCC templates, research content, or model output); nothing here invents language.
import type { AlertFacts, CorruptionType, Glossary, LanguageConfig } from "@/contracts";
import { CorruptionTypeSchema } from "@/contracts";
import { fillTemplate, findTemplate, type FccTemplate } from "@/core/fcc/fill";
import { sourceLocations } from "@/core/gate";
import { applyCorruption } from "./corrupt";

/** Spec 15.3 fixed demo slot values (URL removed). */
export const DEMO_SLOTS = { "SENDING AGENCY": "NWS New York NY", LOCATION: "Queens County", TIME: "11:45 PM EDT" } as const;

export interface CleanItem {
  /** Stable id, e.g. "vi:flash_flood_warning". */
  id: string;
  alertTypeKey: string;
  /** English source text the translation is checked against. */
  sourceText: string;
  /** The clean translation (FCC human translation, or a model draft that passed the gate). */
  cleanText: string;
}

export interface GeneratedCase {
  id: string;
  cleanId: string;
  alertTypeKey: string;
  type: CorruptionType | "clean";
  applied: boolean;
  description: string;
  text: string;
  sourceText: string;
}

/**
 * Spec 15.3 Vietnamese set: English FCC template (filled, URL removed) as the source and the official
 * FCC translation for the same alert type, filled with the same values, as the clean text.
 * Rows flagged with a sourceIssue (the Spanish Tornado Warning) are never used: findTemplate skips them.
 */
export function fccCleanItems(templates: FccTemplate[], languageCode: string): CleanItem[] {
  const keys = [...new Set(templates.map((t) => t.alertTypeKey))].sort();
  const out: CleanItem[] = [];
  for (const key of keys) {
    const en = findTemplate(templates, key, "en");
    const tr = findTemplate(templates, key, languageCode);
    if (!en || !tr) continue;
    out.push({ id: `${languageCode}:${key}`, alertTypeKey: key, sourceText: fillTemplate(en.text, DEMO_SLOTS), cleanText: fillTemplate(tr.text, DEMO_SLOTS) });
  }
  return out;
}

/**
 * Facts used only to drive corruptions when no model extraction ran (rules-only and mock modes).
 * Built with the gate's own no-facts fallbacks so corruptions and checks see the same places/numbers.
 * In live mode the runner uses the model's extracted facts instead.
 */
export function fallbackFacts(item: CleanItem): AlertFacts {
  const input = {
    candidateText: "",
    languageCode: "en",
    format: "wea360" as const,
    source: { text: item.sourceText, facts: null, alertTypeKey: item.alertTypeKey },
    alertId: null,
    alertVersion: null,
    runModelChecks: false,
    generatorModelId: null,
  };
  return {
    hazard: item.alertTypeKey.replace(/_/g, " "),
    locations: sourceLocations(input),
    actions: [],
    directions: [],
    times: item.sourceText.match(/\b\d{1,2}(?::\d{2})?\s?(?:AM|PM)\b[^.]*?(?=[.,;]|$)/gi) ?? [],
    numbers: item.sourceText.match(/\d+(?::\d{2})?/g) ?? [],
  };
}

/** Deterministic PRNG (mulberry32) so the same seed always gives the same sample. */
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

function shuffle<T>(items: T[], seed: number): T[] {
  const r = rng(seed);
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

export interface BuildCasesOptions {
  language: LanguageConfig;
  glossary: Glossary | null;
  /** Facts for each clean item (model-extracted in live mode, fallbackFacts otherwise). */
  factsFor: (item: CleanItem) => AlertFacts;
  seed: number;
  /** Maximum corrupted (applied) cases kept after sampling (spec: 80). */
  limit: number;
}

/**
 * Clean cases plus every applicable corruption of every clean case, sampled to at most `limit` applied
 * corruptions with a fixed seed while keeping every corruption type represented (round-robin by type).
 * Not-applicable attempts are kept (applied: false) so the metrics can report them; they never count in n.
 */
export function buildCases(items: CleanItem[], opts: BuildCasesOptions): GeneratedCase[] {
  const clean: GeneratedCase[] = items.map((it) => ({
    id: `${it.id}:clean`,
    cleanId: it.id,
    alertTypeKey: it.alertTypeKey,
    type: "clean",
    applied: true,
    description: "Unmodified translation.",
    text: it.cleanText,
    sourceText: it.sourceText,
  }));

  const appliedByType = new Map<CorruptionType, GeneratedCase[]>();
  const notApplicable: GeneratedCase[] = [];
  items.forEach((it, i) => {
    const others = items.filter((o) => o.alertTypeKey !== it.alertTypeKey).map((o) => ({ alertTypeKey: o.alertTypeKey, text: o.cleanText }));
    const facts = opts.factsFor(it);
    CorruptionTypeSchema.options.forEach((type, j) => {
      const r = applyCorruption(it.cleanText, type, {
        language: opts.language,
        glossary: opts.glossary,
        sourceFacts: facts,
        otherCleanTexts: others,
        seed: opts.seed * 1000 + i * 17 + j,
      });
      if (r.applied && r.text === it.cleanText) throw new Error(`Corruption ${type} on ${it.id} claimed applied but did not change the text.`);
      const c: GeneratedCase = {
        id: `${it.id}:${type}`,
        cleanId: it.id,
        alertTypeKey: it.alertTypeKey,
        type,
        applied: r.applied,
        description: r.description,
        text: r.text,
        sourceText: it.sourceText,
      };
      if (r.applied) appliedByType.set(type, [...(appliedByType.get(type) ?? []), c]);
      else notApplicable.push(c);
    });
  });

  // Round-robin over types (each type's list shuffled by seed) so every applicable type is represented.
  const queues = CorruptionTypeSchema.options
    .map((t, k) => shuffle(appliedByType.get(t) ?? [], opts.seed + k))
    .filter((q) => q.length > 0);
  const sampled: GeneratedCase[] = [];
  while (sampled.length < opts.limit && queues.some((q) => q.length > 0)) {
    for (const q of queues) {
      if (sampled.length >= opts.limit) break;
      const next = q.shift();
      if (next) sampled.push(next);
    }
  }
  return [...clean, ...sampled, ...notApplicable];
}
