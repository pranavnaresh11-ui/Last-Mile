// Model checks (BUILD_SPEC 11.4) and source fact extraction. Isomorphic (no fs, no server-only):
// the LLM client is passed in. The back-translation call receives ONLY the candidate text and the
// language name; the comparator receives ONLY the two fact records.
import type { AlertFacts, CheckId, CheckResult, CheckStatus, FactMatch } from "@/contracts";
import { BudgetExceededError, DAILY_CAP_REASON } from "@/core/llm/budget";
import { backTranslate, compareFacts, extractFacts } from "@/core/llm/calls";
import type { LlmClient } from "@/core/llm/client";
import type { ComparatorOutput } from "@/core/llm/schemas";
import { computeFactMatches, decideHazard, type HazardDecision } from "./factMatch";
import { CHECK_LABELS } from "./rules";
import { normalize } from "./text";
import { clockForms, containsClock, parseTimes, uses24HourForm } from "./times";
import type { GateDeps, GateInput } from "./types";

export const NO_KEY_REASON = "model check unavailable (no API key)";
export const MODEL_FAILED_REASON =
  "Model check could not run: the checker model returned no answer (timeout, error or incomplete output). This row is not counted as a pass.";
export const MODEL_RATE_LIMITED_REASON =
  "Model check could not run: the checker model's provider was rate-limiting requests (HTTP 429). This row is not counted as a pass.";
/** The skip reason for a failed model call: rate limits get their own wording. */
export function modelFailedReason(err: unknown): string {
  return (err as { status?: number } | null)?.status === 429 ? MODEL_RATE_LIMITED_REASON : MODEL_FAILED_REASON;
}
export const MODEL_OFF_REASON = "Model checks were not requested for this run.";
export const NO_FACTS_REASON = "Model check could not run: the facts of the original alert could not be extracted.";

/** Model-layer rows in display order. */
export const MODEL_CHECK_IDS: CheckId[] = [
  "back_translation",
  "fact_protective_action",
  "fact_negation",
  "fact_direction",
  "fact_location",
  "fact_hazard",
  "fact_time",
  "fact_numbers",
  "no_added_instruction",
];

function row(id: CheckId, status: CheckStatus, reason: string, detail?: Record<string, unknown>): CheckResult {
  return { id, layer: "model", status, label: CHECK_LABELS[id], reason, ...(detail ? { detail } : {}) };
}

export function skipAll(reason: string, ids: CheckId[] = MODEL_CHECK_IDS): CheckResult[] {
  return ids.map((id) => row(id, "skip", reason));
}

/**
 * 12.2 extraction (verifier model, cached). null when there is no client or the call fails.
 * A per-IP rate limit is re-thrown so the route can answer 429.
 */
export async function extractSourceFacts(
  sourceText: string,
  llm: LlmClient | null,
  clientKey: string | null = null,
): Promise<AlertFacts | null> {
  if (!llm || !sourceText.trim()) return null;
  try {
    return (await extractFacts(llm, sourceText, { clientKey })).value;
  } catch (err) {
    if (err instanceof BudgetExceededError && err.code === "rate_limited") throw err;
    logModelFailure("extract_facts", err);
    return null;
  }
}

/** One line per failed model call: kind and HTTP status only, never prompts, texts or keys. */
export function logModelFailure(call: string, err: unknown): void {
  const kind = (err as { kind?: string } | null)?.kind ?? (err as { code?: string } | null)?.code ?? "error";
  const status = (err as { status?: number } | null)?.status;
  console.warn(`[llm] ${call} failed: ${kind}${status ? ` (HTTP ${status})` : ""}`);
}

// ---------- deterministic comparisons on the fact records ----------

const actionText = (a: AlertFacts["actions"][number]) => [a.verb, a.object].filter(Boolean).join(" ");

export function factNegation(source: AlertFacts, back: AlertFacts): CheckResult {
  const src = source.actions.filter((a) => a.negated);
  const bck = back.actions.filter((a) => a.negated);
  if (src.length === 0) return row("fact_negation", "pass", "The original has no \"do not\" instruction.");
  if (bck.length >= src.length) {
    return row("fact_negation", "pass", src.length === 1 ? "The \"do not\" instruction is still negated." : `All ${src.length} "do not" instructions are still negated.`, {
      source: src.map(actionText),
      back: bck.map(actionText),
    });
  }
  // Name the source prohibition that has no negated counterpart ("attempt to travel" matches "travel").
  const words = (a: AlertFacts["actions"][number]) => new Set(actionText(a).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2));
  const matches = (s: AlertFacts["actions"][number], b: AlertFacts["actions"][number]) => {
    const sw = words(s);
    return s.verb.toLowerCase() === b.verb.toLowerCase() || sw.has(b.verb.toLowerCase());
  };
  const used = new Set<number>();
  const lost =
    src.find((a) => {
      const i = bck.findIndex((b, j) => !used.has(j) && matches(a, b));
      if (i === -1) return true;
      used.add(i);
      return false;
    }) ?? src[0]!;
  return row("fact_negation", "fail", `In the back-translation, the instruction "${actionText(lost)}" is no longer negated.`, {
    source: src.map(actionText),
    back: bck.map(actionText),
  });
}

export function factNumbers(sourceText: string, source: AlertFacts, backTranslation: string): CheckResult {
  const nums = [...new Set(source.numbers.map((n) => normalize(n, null)).filter((n) => /\d/.test(n)))];
  if (nums.length === 0) return row("fact_numbers", "pass", "The original has no numbers.");
  const back = normalize(backTranslation, null);
  const times = parseTimes(sourceText);
  const missing: string[] = [];
  for (const n of nums) {
    const digits = n.replace(/\D/g, "");
    const asTime = times.find((t) => t.raw.replace(/\D/g, "") === digits);
    const esc = n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const found = asTime ? containsClock(back, clockForms(asTime)) : new RegExp(`(?<![\\d:])${esc}(?![\\d]|:\\d)`).test(back);
    if (!found) missing.push(n);
  }
  if (missing.length) return row("fact_numbers", "fail", `The back-translation does not contain the number ${missing[0]} from the original.`, { missing, expected: nums });
  return row("fact_numbers", "pass", nums.length === 1 ? "The number from the original is in the back-translation." : `All ${nums.length} numbers from the original are in the back-translation.`, { expected: nums });
}

export function factTime(sourceText: string, backTranslation: string): CheckResult {
  const list = parseTimes(sourceText);
  if (list.length === 0) return row("fact_time", "pass", "The original has no clock times.");
  const back = normalize(backTranslation, null);
  const backTimes = parseTimes(backTranslation);
  for (const t of list) {
    const raw = t.raw.trim();
    if (!containsClock(back, clockForms(t))) {
      return row("fact_time", "fail", `The back-translation does not contain the time ${raw}.`, { time: raw });
    }
    if (!t.meridiem) continue;
    const sameClock = backTimes.filter((b) => b.minute === t.minute && (b.hour12 ?? (b.hour24 % 12 || 12)) === t.hour12);
    const right = sameClock.some((b) => b.meridiem === t.meridiem) || uses24HourForm(back, t);
    const flipped = sameClock.find((b) => b.meridiem !== null && b.meridiem !== t.meridiem);
    if (!right && flipped) {
      return row("fact_time", "fail", `The back-translation changes ${raw} to ${flipped.raw.trim()}.`, { time: raw, back: flipped.raw.trim() });
    }
    // Same rule as the rule-layer times check: a PM time must say PM; a plain morning time may omit AM.
    if (!right && !(t.meridiem === "am" && t.hour12 === t.hour24)) {
      return row("fact_time", "fail", `The back-translation does not show ${raw} as ${t.meridiem.toUpperCase()}.`, { time: raw });
    }
  }
  return row("fact_time", "pass", list.length === 1 ? "The time from the original is in the back-translation." : `All ${list.length} times from the original are in the back-translation.`, {
    times: list.map((t) => t.raw.trim()),
  });
}

function comparatorRows(c: ComparatorOutput): CheckResult[] {
  const item = (id: CheckId, v: { match: boolean; reason: string }, extra?: Record<string, unknown>) =>
    row(id, v.match ? "pass" : "fail", v.reason.trim() || (v.match ? "Meaning kept." : "Meaning changed."), extra);
  return [
    item("fact_protective_action", c.protective_action),
    item("fact_direction", c.direction),
    item("fact_location", c.location),
    item("fact_hazard", c.hazard),
    item("no_added_instruction", c.no_added_instruction, { added: c.no_added_instruction.added }),
  ];
}

/**
 * R-B-4 item 1: a deterministic hazard decision replaces the comparator's fact_hazard verdict (the model is not
 * the deciding vote on a glossary term). The model's own verdict stays in the detail for transparency.
 */
function hazardRow(d: HazardDecision, model: CheckResult, source: string, back: string): CheckResult {
  return row("fact_hazard", d.status, d.reason, { rule: d.rule, source, back, deterministic: true, modelStatus: model.status, modelReason: model.reason });
}

/** R-B-4 item 1 switch: true = sourced glossary/hazard-family data decides fact_hazard when it can (Hari 10:35, freeze lifted). */
export const DETERMINISTIC_HAZARD = true;

const order = (rows: CheckResult[]) => MODEL_CHECK_IDS.map((id) => rows.find((r) => r.id === id)!).filter(Boolean);

export interface ModelChecksOutput {
  checks: CheckResult[];
  backTranslation: string | null;
  backFacts: AlertFacts | null;
  /** true when the back-translation and comparator calls both ran (verifier id goes on the result). */
  ran: boolean;
  /** Model that answered the checker calls (back-translation, comparator); differs from the configured one after a quota fallback. */
  verifierModelUsed?: string | null;
  /** Per-fact match status (GateResult.factMatches); only when the back-translation ran and was readable. */
  factMatches?: FactMatch[];
}

/** 11.4. Never throws except a per-IP rate limit (the route answers 429). */
export async function runModelChecks(input: GateInput, deps: GateDeps): Promise<ModelChecksOutput> {
  const none = (reason: string): ModelChecksOutput => ({ checks: skipAll(reason), backTranslation: null, backFacts: null, ran: false });
  if (!input.runModelChecks) return none(MODEL_OFF_REASON);
  if (!deps.llm) return none(NO_KEY_REASON);
  const facts = input.source.facts;
  if (!facts) return none(NO_FACTS_REASON);
  const languageName = deps.content.language?.name ?? deps.languageName ?? input.languageCode;
  const ctx = { clientKey: deps.clientKey ?? null };

  const failReason = (err: unknown): string => {
    logModelFailure("model_check", err);
    if (err instanceof BudgetExceededError) {
      if (err.code === "rate_limited") throw err;
      return DAILY_CAP_REASON;
    }
    return modelFailedReason(err);
  };

  // 1. back-translation: candidate text and language name only.
  let bt;
  let usedModel: string | null = null;
  try {
    const r = await backTranslate(deps.llm, languageName, input.candidateText, ctx);
    bt = r.value;
    usedModel = r.model;
  } catch (err) {
    return none(failReason(err));
  }

  if (!bt.language_ok) {
    const rest = MODEL_CHECK_IDS.filter((id) => id !== "back_translation");
    return {
      checks: [
        row("back_translation", "fail", `The checker could not read this text as ${languageName}.`, { backTranslation: bt.back_translation }),
        ...skipAll(`Skipped: the text could not be read as ${languageName}.`, rest),
      ],
      backTranslation: bt.back_translation,
      backFacts: bt.facts,
      ran: true,
      verifierModelUsed: usedModel,
    };
  }

  const btRow =
    bt.uncertainties.length > 0
      ? row("back_translation", "warn", `Back-translated, with ${bt.uncertainties.length} unclear ${bt.uncertainties.length === 1 ? "word" : "words"}: ${bt.uncertainties.join("; ")}`.slice(0, 400), {
          uncertainties: bt.uncertainties,
        })
      : row("back_translation", "pass", "The checker translated the text back to English without seeing the original.");

  const deterministic = [factNegation(facts, bt.facts), factTime(input.source.text, bt.back_translation), factNumbers(input.source.text, facts, bt.back_translation)];

  // 3. comparator: fresh context, fact records only.
  let comparator: CheckResult[];
  let cmp: ComparatorOutput | null = null;
  try {
    const r = await compareFacts(deps.llm, facts, bt.facts, ctx);
    usedModel = r.model;
    cmp = r.value;
    comparator = comparatorRows(cmp);
  } catch (err) {
    comparator = skipAll(failReason(err), ["fact_protective_action", "fact_direction", "fact_location", "fact_hazard", "no_added_instruction"]);
  }

  // Deterministic hazard verdict (R-B-4 item 1). On since 10:35 (freeze lifted). It changed no served demo verdict
  // (all stored results are exact matches); B-009 was measured before it was switched on.
  const hazard = DETERMINISTIC_HAZARD ? decideHazard(facts.hazard, bt.facts.hazard, input.candidateText, deps.content) : null;
  if (hazard) comparator = comparator.map((r) => (r.id === "fact_hazard" ? hazardRow(hazard, r, facts.hazard, bt.facts.hazard) : r));

  const checks = order([btRow, ...deterministic, ...comparator]);
  const passed = (id: CheckId) => checks.find((r) => r.id === id)?.status === "pass";
  const factMatches = computeFactMatches({
    source: facts,
    back: bt.facts,
    comparator: cmp,
    hazard,
    negationOk: passed("fact_negation"),
    timeOk: passed("fact_time"),
    numbersOk: passed("fact_numbers"),
  });
  return { checks, backTranslation: bt.back_translation, backFacts: bt.facts, ran: true, verifierModelUsed: usedModel, factMatches };
}
