// Flyer design studio (planned item "Flyer design studio"). Pure helpers: the hand-off from the export panel,
// whether the page may show a printable flyer, and hazard/action emphasis from sourced content only.
import { z } from "zod";
import { ReviewerSchema, type ExportResult, type Glossary, type LanguageConfig } from "@/contracts";
import { graphemes } from "@/core/limits";
import { exportView } from "@/features/export/logic";

export const FLYER_HANDOFF_KEY = "lastmile:flyer-handoff";

/**
 * What the export panel hands to the flyer page (sessionStorage, this tab only). It is NOT trusted: the flyer page
 * sends the text and token back to /api/export, which re-checks the signature, text hash, rules and alert currency.
 * The reviewer decision is the one the human already gave and the server recorded in the export.
 */
export const FlyerHandoffSchema = z.object({
  v: z.literal(1),
  alertId: z.string().min(1),
  mode: z.enum(["live", "demo"]),
  languageCode: z.string().min(1),
  text: z.string().min(1).max(2000),
  token: z.string().min(1),
  reviewer: ReviewerSchema,
});
export type FlyerHandoff = z.infer<typeof FlyerHandoffSchema>;

export function parseHandoff(raw: string | null, alertId: string): FlyerHandoff | null {
  if (!raw) return null;
  try {
    const parsed = FlyerHandoffSchema.safeParse(JSON.parse(raw));
    return parsed.success && parsed.data.alertId === alertId ? parsed.data : null;
  } catch {
    return null;
  }
}

/** A hand-off from a ready flyer-format export (the reviewer decision is the server's recorded one). */
export function handoffFromExport(result: ExportResult, token: string, candidateText: string, mode: "live" | "demo"): FlyerHandoff | null {
  if (exportView(result).kind !== "ready" || !result.record) return null;
  const r = result.record;
  if (r.channel !== "flyer" || r.text !== candidateText || !r.alertId || !token) return null;
  return { v: 1, alertId: r.alertId, mode, languageCode: r.languageCode, text: r.text, token, reviewer: r.reviewer };
}

export type FlyerState =
  | { kind: "no_text" }
  | { kind: "checking" }
  | { kind: "not_checked"; reason: string }
  | { kind: "passed"; result: ExportResult };

/** Printable only after the server re-ran export for this exact text in the flyer format and said ok. */
export function flyerState(handoff: FlyerHandoff | null, result: ExportResult | undefined, pending: boolean, error: boolean): FlyerState {
  if (!handoff) return { kind: "no_text" };
  if (pending) return { kind: "checking" };
  if (error) return { kind: "not_checked", reason: "The server re-check could not run, so this flyer is not checked." };
  if (!result) return { kind: "checking" };
  const view = exportView(result);
  if (view.kind === "blocked") return { kind: "not_checked", reason: view.reason };
  const r = result.record;
  if (!r || r.channel !== "flyer" || r.text !== handoff.text) {
    return { kind: "not_checked", reason: "The server's re-check was not for this exact flyer text." };
  }
  return { kind: "passed", result };
}

export type Paper = "a4" | "letter";
export const PAPERS: { value: Paper; label: string; css: string }[] = [
  { value: "letter", label: "US Letter", css: "letter portrait" },
  { value: "a4", label: "A4", css: "A4 portrait" },
];

/** Large type that still fits one page: the flyer format allows up to 600 characters (our choice). */
export function translationTypeSize(text: string): "xl" | "lg" | "md" {
  const n = graphemes(text).length;
  if (n <= 220) return "xl";
  if (n <= 400) return "lg";
  return "md";
}

export type Emphasis = "hazard" | "action";
export interface Term {
  text: string;
  kind: Emphasis;
}
export interface Segment {
  text: string;
  kind: Emphasis | null;
}

/**
 * Terms to emphasize in the translation, from sourced content only: glossary hazard and action entries with
 * status "sourced" (target and variants), and the language's sourced negation markers (as actions).
 */
export function targetTerms(glossary: Glossary | null, config: LanguageConfig | null): Term[] {
  const out: Term[] = [];
  for (const e of glossary?.entries ?? []) {
    if (e.status !== "sourced" || (e.category !== "hazard" && e.category !== "action")) continue;
    for (const t of [e.target, ...e.variants]) if (t.trim()) out.push({ text: t, kind: e.category });
  }
  for (const m of config?.negationMarkers ?? []) if (m.text.trim() && m.source) out.push({ text: m.text, kind: "action" });
  return out;
}

/** Terms for the English source: the same sourced glossary entries' English triggers, plus "do not" / "don't". */
export function englishTerms(glossary: Glossary | null): Term[] {
  const out: Term[] = [
    { text: "do not", kind: "action" },
    { text: "don't", kind: "action" },
  ];
  for (const e of glossary?.entries ?? []) {
    if (e.status !== "sourced" || (e.category !== "hazard" && e.category !== "action")) continue;
    for (const t of e.en) if (t.trim()) out.push({ text: t, kind: e.category });
  }
  return out;
}

const WORDISH = /[\p{L}\p{M}\p{N}]/u;

/**
 * Splits `text` into plain and emphasized segments. Longest term wins; matches are case-insensitive and must
 * stand as whole words (no letter or combining mark directly before or after), so short markers never light up
 * inside longer words.
 */
export function emphasize(text: string, terms: readonly Term[]): Segment[] {
  const sorted = [...terms].filter((t) => t.text.length > 0).sort((a, b) => b.text.length - a.text.length);
  const lower = text.toLocaleLowerCase();
  const segments: Segment[] = [];
  let plain = "";
  let i = 0;
  while (i < text.length) {
    let hit: Term | null = null;
    if (i === 0 || !WORDISH.test(text[i - 1]!)) {
      for (const t of sorted) {
        const needle = t.text.toLocaleLowerCase();
        if (!lower.startsWith(needle, i)) continue;
        const after = text[i + needle.length];
        if (after !== undefined && WORDISH.test(after)) continue;
        hit = t;
        break;
      }
    }
    if (hit) {
      if (plain) segments.push({ text: plain, kind: null });
      plain = "";
      segments.push({ text: text.slice(i, i + hit.text.length), kind: hit.kind });
      i += hit.text.length;
    } else {
      plain += text[i];
      i++;
    }
  }
  if (plain) segments.push({ text: plain, kind: null });
  return segments;
}
