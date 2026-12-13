// Compose loop (BUILD_SPEC 12.6). Isomorphic: the LLM client and content are passed in.
// Tokens are added by the route. Model output is never edited.
import { CONTRACT_VERSION, type AlertFacts, type Format, type TrimReport } from "@/contracts";
import { acceptedRenderings, entriesTriggeredBy, sourcedEntries } from "@/core/glossary";
import { FORMAT_LIMITS, countText } from "@/core/limits";
import { BudgetExceededError, DAILY_CAP_REASON } from "@/core/llm/budget";
import { composeDraft } from "@/core/llm/calls";
import { glossaryLine, type ComposerPromptInput } from "@/core/llm/prompts";
import type { ComposerOutput } from "@/core/llm/schemas";
import type { AreaCounties } from "./counties";
import { NO_FACTS_REASON, NO_KEY_REASON, extractSourceFacts, logModelFailure, modelFailedReason, skipAll } from "./model";
import { FORMAT_LABELS, runRuleChecks, sourceLocations } from "./rules";
import { type GateCore, runGate } from "./run";
import { runSourceChecks } from "./source";
import { blockedBy, decideStatus, hashText, rulesOnlyStatus } from "./status";
import { parseTimes } from "./times";
import type { ContentBundle, GateDeps, GateInput } from "./types";

export const MAX_COMPOSE_ATTEMPTS = 3;

export interface ComposeInput {
  /** English text the composer translates and the gate checks against. */
  composeSource: string;
  alertTypeKey: string | null;
  alertId: string | null;
  alertVersion: string | null;
  languageCode: string;
  format: Format;
  /** Pre-extracted source facts (e.g. cached by the route); extracted here when absent. */
  sourceFacts?: AlertFacts | null;
  /** The alert's county list, for the "Places kept" county rule. */
  area?: AreaCounties | null;
}

export interface ComposeAttemptCore {
  attempt: number;
  candidateText: string;
  gate: GateCore;
  feedbackGiven: string[];
}

export interface ComposeCore {
  contractVersion: number;
  translator: "llm" | "fcc_template";
  status: GateCore["status"];
  attempts: ComposeAttemptCore[];
  final: GateCore;
  trimReport: TrimReport | null;
  note: string | null;
}

const SPACELESS_SCRIPTS = new Set(["Thai", "Lao", "Khmer", "Myanmar", "Han", "Hiragana", "Katakana", "Tibetan"]);

/**
 * Length rule the composer can count: segments and seconds are turned into characters or words.
 * This only steers the generator prompt; the gate's char_limit row always measures the real limit.
 */
export function composerLimit(
  format: Format,
  script: string | null,
  languageCode?: string,
): { limit: number; unit: string; formatLabel: string } {
  const f = FORMAT_LIMITS[format];
  // Latin script is not enough for GSM-7: Vietnamese diacritics (and Spanish á í ó ú) force UCS-2.
  // With a language code, only English is assumed to fit GSM-7 (A-016 decision).
  const gsm7 = (script === null || script === "Latin") && (languageCode === undefined || languageCode === "en");
  if (format === "sms") {
    // 2 segments: GSM-7 2x153, UCS-2 2x67.
    return { limit: gsm7 ? 306 : 134, unit: "characters", formatLabel: `${FORMAT_LABELS.sms}, at most 2 segments` };
  }
  if (format === "radio") {
    const spaceless = script !== null && SPACELESS_SCRIPTS.has(script);
    return spaceless
      ? { limit: Math.floor(30 * 4), unit: "characters", formatLabel: `${FORMAT_LABELS.radio}, about 30 seconds read aloud` }
      : { limit: Math.floor(30 * 2.5), unit: "words", formatLabel: `${FORMAT_LABELS.radio}, about 30 seconds read aloud` };
  }
  return { limit: f.limit ?? 600, unit: "characters", formatLabel: FORMAT_LABELS[format] };
}

export function buildComposerPrompt(input: ComposeInput, content: ContentBundle, languageName: string): ComposerPromptInput {
  const src = input.composeSource;
  const glossaryLines = entriesTriggeredBy(content.glossary, src).map((e) => glossaryLine(e.en[0] ?? e.key, acceptedRenderings(e)));
  const items = (input.alertTypeKey && content.mustPreserve?.alertTypes[input.alertTypeKey]) || [];
  const lower = src.toLowerCase();
  const sourced = sourcedEntries(content.glossary);
  const mustPreserveLines: string[] = [];
  for (const item of items) {
    if (item.requiredWhen === "sourceMentions" && !(item.enTriggers ?? []).some((t) => lower.includes(t.toLowerCase()))) continue;
    if (item.kind === "glossary") {
      const entry = sourced.find((e) => e.key === item.glossaryKey);
      if (entry) mustPreserveLines.push(`- ${item.itemId}: use "${entry.target}"`);
    } else if (item.kind === "time") {
      mustPreserveLines.push(`- ${item.itemId}: keep every time from the source with its AM/PM meaning`);
    } else {
      const markers = (content.language?.negationMarkers ?? []).map((m) => m.text);
      mustPreserveLines.push(`- ${item.itemId}: keep every "do not" as a negation${markers.length ? ` (${markers.join(", ")})` : ""}`);
    }
  }
  return {
    languageName,
    languageCode: input.languageCode,
    ...composerLimit(input.format, content.language?.script ?? null, input.languageCode),
    glossaryLines,
    mustPreserveLines,
  };
}

/** Gate result for "no draft": source checks, a char_limit pass on the empty text, model rows skipped. */
export function noDraftGate(input: ComposeInput, facts: AlertFacts | null, skipReason: string, deps: GateDeps): GateCore {
  const gi = gateInput(input, "", facts, null, null);
  const charRow = runRuleChecks(gi, deps.content).filter((c) => c.id === "char_limit");
  const checks = [...runSourceChecks(gi), ...charRow, ...skipAll(skipReason)];
  return {
    contractVersion: CONTRACT_VERSION,
    status: decideStatus(checks),
    blockedBy: blockedBy(checks),
    rulesOnlyStatus: rulesOnlyStatus(checks),
    checks,
    candidateText: "",
    textHash: hashText(""),
    languageCode: input.languageCode,
    format: input.format,
    alertId: input.alertId,
    alertVersion: input.alertVersion,
    sourceFacts: facts,
    backTranslation: null,
    backFacts: null,
    charCount: countText("", input.format),
    modelIds: { generator: null, verifier: null, extractor: facts && deps.llm ? deps.llm.verifierModel : null },
    checkedAt: deps.now().toISOString(),
  };
}

function gateInput(input: ComposeInput, text: string, facts: AlertFacts | null, generator: string | null, extractor: string | null): GateInput {
  return {
    candidateText: text,
    languageCode: input.languageCode,
    format: input.format,
    source: { text: input.composeSource, facts, alertTypeKey: input.alertTypeKey, factsModelId: extractor, area: input.area ?? null },
    alertId: input.alertId,
    alertVersion: input.alertVersion,
    runModelChecks: true,
    generatorModelId: generator,
  };
}

/** Reasons fed back to the composer: every failed check, plus warns that block a pass. */
export function feedbackFrom(gate: GateCore): string[] {
  return gate.checks.filter((c) => c.status === "fail" || (c.status === "warn" && (c.id === "script" || c.id === "times"))).map((c) => `${c.label}: ${c.reason}`);
}

const modelUnavailable = (gate: GateCore) => gate.checks.some((c) => c.layer === "model" && c.status === "skip");

export async function composeLoop(input: ComposeInput, deps: GateDeps): Promise<ComposeCore> {
  const llm = deps.llm;
  const done = (final: GateCore, attempts: ComposeAttemptCore[], last: ComposerOutput | null, note: string | null, status = final.status): ComposeCore => ({
    contractVersion: CONTRACT_VERSION,
    translator: "llm",
    status,
    attempts,
    final,
    trimReport: last ? { kept: last.kept, dropped: last.dropped, note: last.reason ?? "" } : null,
    note,
  });

  if (!llm) {
    return done(noDraftGate(input, null, NO_KEY_REASON, deps), [], null, "No draft: the model is not configured on this server.", "needs_human");
  }

  const facts = input.sourceFacts ?? (await extractSourceFacts(input.composeSource, llm, deps.clientKey ?? null));
  if (!facts) {
    return done(noDraftGate(input, null, NO_FACTS_REASON, deps), [], null, "No draft: the facts of the original alert could not be extracted.", "needs_human");
  }
  if (facts.actions.length === 0) {
    const g = noDraftGate(input, facts, "Skipped: the original states no protective action.", deps);
    return done(g, [], null, "No draft: the original alert states no protective action.", "needs_human");
  }

  const languageName = deps.content.language?.name ?? deps.languageName ?? input.languageCode;
  const prompt = buildComposerPrompt(input, deps.content, languageName);
  const attempts: ComposeAttemptCore[] = [];
  let feedback: string[] = [];
  let last: ComposerOutput | null = null;

  for (let n = 1; n <= MAX_COMPOSE_ATTEMPTS; n++) {
    const prev = attempts.at(-1);
    let out: ComposerOutput;
    let generatorUsed = llm.generatorModel;
    try {
      const r = await composeDraft(llm, prompt, input.composeSource, facts, prev ? { reasons: feedback, previousText: prev.candidateText } : undefined, { clientKey: deps.clientKey ?? null });
      out = r.value;
      generatorUsed = r.model;
    } catch (err) {
      if (err instanceof BudgetExceededError && err.code === "rate_limited") throw err;
      logModelFailure("compose_message", err);
      const why = err instanceof BudgetExceededError ? DAILY_CAP_REASON : modelFailedReason(err);
      if (prev) return done(prev.gate, attempts, last, `Stopped after attempt ${prev.attempt}: ${why}`, prev.gate.status);
      return done(noDraftGate(input, facts, why, deps), [], null, `No draft: ${why}`, "needs_human");
    }
    last = out;
    const gate = await runGate(gateInput(input, out.text, facts, generatorUsed, (llm.servingModel?.(llm.verifierModel) ?? llm.verifierModel)), deps);
    attempts.push({ attempt: n, candidateText: out.text, gate, feedbackGiven: feedback });
    if (out.cannot_fit) {
      return done(gate, attempts, out, out.reason?.trim() || "The protective action and its hazard do not both fit in this format.", "needs_human");
    }
    if (gate.status === "passed_automated") break;
    if (gate.status === "needs_human" && modelUnavailable(gate)) break;
    feedback = feedbackFrom(gate);
  }

  const final = attempts.at(-1)!.gate;
  return done(final, attempts, last, null);
}

// ---------- FCC template translator (12.6, A-017) ----------

export interface TemplateSlots {
  "SENDING AGENCY"?: string;
  LOCATION?: string;
  TIME?: string;
  URL?: string;
}

/** Slot values from the source: agency = senderName, 1-3 locations, the expiry time phrase, no URL. */
export function templateSlots(composeSource: string, facts: AlertFacts | null, senderName: string | null): TemplateSlots {
  const probe = gateInput({ composeSource, alertTypeKey: null, alertId: null, alertVersion: null, languageCode: "en", format: "wea360" }, "", facts, null, null);
  const locations = (facts?.locations.length ? facts.locations : sourceLocations(probe)).slice(0, 3);
  const until = facts?.times.find((t) => /until|expires?|through/i.test(t)) ?? facts?.times[0] ?? parseTimes(composeSource)[0]?.raw ?? "";
  const time = until.replace(/^\s*(until|expires?( at)?|through)\s+/i, "").trim();
  const slots: TemplateSlots = {};
  if (senderName?.trim()) slots["SENDING AGENCY"] = senderName.trim();
  if (locations.length) slots.LOCATION = locations.join(", ");
  if (time) slots.TIME = time;
  return slots;
}

/** Runs the gate once on a filled FCC template. No retries; attempts.length === 1. */
export async function composeFromTemplate(input: ComposeInput, filledText: string, deps: GateDeps, facts: AlertFacts | null): Promise<ComposeCore> {
  const gate = await runGate(gateInput(input, filledText, facts, null, facts && deps.llm ? deps.llm.verifierModel : null), deps);
  return {
    contractVersion: CONTRACT_VERSION,
    translator: "fcc_template",
    status: gate.status,
    attempts: [{ attempt: 1, candidateText: filledText, gate, feedbackGiven: [] }],
    final: gate,
    trimReport: null,
    note: "Official FCC template text with the slots filled from the alert. Checked once, not rewritten.",
  };
}
