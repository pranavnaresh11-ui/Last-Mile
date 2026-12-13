// Second back-translator (Planned): compare two independent English back-translations of the same checked text.
// Pure and isomorphic. The server does not produce a second back-translation yet; this module reads one if the
// server ever provides it (see SECOND_BT_DETAIL_KEY) and compares any two back-translations with rules only.
import { z } from "zod";
import type { GateResult } from "@/contracts";
import { normalize, tokenize } from "@/core/gate/text";
import { parseTimes } from "@/core/gate/times";
import { negatedClauses, plainNumbers } from "@/features/sourceguard/logic";

/**
 * Where the UI looks for a second back-translation: `detail.secondBackTranslation` on the `back_translation`
 * check row. CheckResult.detail is a free record, so this needs no contract change; a later contract version
 * can promote it to a top-level GateResult field and readSecondBackTranslation can read both.
 */
export const SECOND_BT_DETAIL_KEY = "secondBackTranslation";

export const SecondBackTranslationSchema = z.object({
  model: z.string().min(1),
  text: z.string().min(1),
  languageOk: z.boolean().optional(),
});
export type SecondBackTranslation = z.infer<typeof SecondBackTranslationSchema>;

/** The second back-translation the server attached to the gate result, or null (not configured / not run). */
export function readSecondBackTranslation(gate: Pick<GateResult, "checks"> | null | undefined): SecondBackTranslation | null {
  const row = gate?.checks.find((c) => c.id === "back_translation");
  const raw = row?.detail?.[SECOND_BT_DETAIL_KEY];
  const parsed = SecondBackTranslationSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export type ModelFamily = "Google Gemini" | "Anthropic Claude" | "OpenAI (gpt-oss)" | "Meta Llama" | "unknown";

/** The model family of a model id as the app names them (`claude:`, `groq:<vendor>/<model>`, bare Gemini ids). */
export function modelFamily(id: string | null | undefined): ModelFamily {
  const raw = id?.trim().toLowerCase() ?? "";
  if (!raw) return "unknown";
  if (raw.startsWith("claude:") || raw.startsWith("claude-")) return "Anthropic Claude";
  const name = raw.startsWith("groq:") ? raw.slice("groq:".length) : raw;
  if (name.startsWith("gemini")) return "Google Gemini";
  if (name.includes("gpt-oss") || name.startsWith("openai/")) return "OpenAI (gpt-oss)";
  if (name.includes("llama")) return "Meta Llama";
  return "unknown";
}

/** True when the second checker's family differs from both the generator's and the first checker's. */
export function isThirdFamily(second: string, generator: string | null, verifier: string | null): boolean {
  const f = modelFamily(second);
  if (f === "unknown") return false;
  return f !== modelFamily(generator) && f !== modelFamily(verifier);
}

export type CompareStatus = "agree" | "differ";

export interface CompareRow {
  id: "negations" | "times" | "numbers" | "words";
  label: string;
  status: CompareStatus;
  reason: string;
  onlyFirst: string[];
  onlySecond: string[];
}

export interface BackTranslationComparison {
  overall: CompareStatus;
  rows: CompareRow[];
  /** Share of distinct words (3+ letters) the two texts have in common (Jaccard), 0..1. Informational. */
  wordOverlap: number;
}

const diff = (a: string[], b: string[]) => {
  const sb = new Set(b);
  return [...new Set(a)].filter((x) => !sb.has(x));
};

function setRow(id: CompareRow["id"], label: string, what: string, a: string[], b: string[]): CompareRow {
  const onlyFirst = diff(a, b);
  const onlySecond = diff(b, a);
  if (onlyFirst.length === 0 && onlySecond.length === 0) {
    const n = new Set(a).size;
    return { id, label, status: "agree", reason: n === 0 ? `Neither back-translation has ${what}.` : `Both back-translations have the same ${what}: ${[...new Set(a)].join(", ")}.`, onlyFirst, onlySecond };
  }
  const parts = [
    onlyFirst.length ? `only the first has ${onlyFirst.map((x) => `"${x}"`).join(", ")}` : "",
    onlySecond.length ? `only the second has ${onlySecond.map((x) => `"${x}"`).join(", ")}` : "",
  ].filter(Boolean);
  return { id, label, status: "differ", reason: `The ${what} differ: ${parts.join("; ")}.`, onlyFirst, onlySecond };
}

const timeKey = (text: string) => parseTimes(text).map((t) => `${t.hour24}:${String(t.minute).padStart(2, "0")}${t.meridiem ? "" : "?"}`);

/**
 * Rules-only comparison of two English back-translations. "differ" on negations, times or numbers means at least
 * one of the two checkers read the text differently; a person should look. Word overlap is shown but never decides.
 */
export function compareBackTranslations(first: string, second: string): BackTranslationComparison {
  const negVerbs = (t: string) => negatedClauses(t).map((c) => `${c.cue.toLowerCase().replace("’", "'")} ${c.verb}`);
  const rows: CompareRow[] = [
    setRow("negations", '"Do not" instructions', '"do not" instructions', negVerbs(first), negVerbs(second)),
    setRow("times", "Times", "clock times", timeKey(first), timeKey(second)),
    setRow("numbers", "Numbers", "numbers", plainNumbers(first), plainNumbers(second)),
  ];
  const words = (t: string) => new Set(tokenize(normalize(t, null)).filter((w) => w.length >= 3));
  const wa = words(first);
  const wb = words(second);
  const union = new Set([...wa, ...wb]);
  const common = [...wa].filter((w) => wb.has(w)).length;
  const wordOverlap = union.size === 0 ? 1 : common / union.size;
  rows.push({
    id: "words",
    label: "Word overlap",
    status: "agree",
    reason: `${Math.round(wordOverlap * 100)}% of the distinct words are shared. Different wording is normal; this row never decides the result.`,
    onlyFirst: [],
    onlySecond: [],
  });
  return { overall: rows.some((r) => r.status === "differ") ? "differ" : "agree", rows, wordOverlap };
}
