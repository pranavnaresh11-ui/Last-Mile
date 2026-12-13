// Harness gate runners (BUILD_SPEC 15.4, task B-009). The runner calls the gate in-process, never over HTTP.
// Three modes:
//   rules-only: source + rule layers only (no model calls). Its "status" is the rules-only status; the
//               full-gate status needs model checks, so rules-only runs never produce a metrics file.
//   mock-ai:    rules plus a deterministic fake model layer (every model check passes). Tests only.
//   live:       Lane A's full gate (runGate, A-010) with real model calls (Gemini writes, Groq checks);
//               the LLM client is passed in, usually wrapped by pacedLlmClient (./pacing).
import type { AlertFacts, CheckId, CheckResult, Format, GateStatus } from "@/contracts";
import { composeLoop, decideStatus, rulesOnlyStatus, runGate, runRuleChecks, runSourceChecks } from "@/core/gate";
import type { LlmClient } from "@/core/llm/client";
import type { ContentBundle, GateInput } from "@/core/gate/types";
import type { HarnessCase } from "@/core/metrics";
import type { CleanItem, GeneratedCase } from "./cases";

export type HarnessMode = "rules-only" | "mock-ai" | "live";

export interface RunInput {
  candidateText: string;
  languageCode: string;
  sourceText: string;
  alertTypeKey: string;
  /** Model-extracted facts in live mode; null otherwise (the gate then uses its own fallbacks). */
  facts: AlertFacts | null;
}

export interface RunOutput {
  status: GateStatus;
  rulesOnlyStatus: GateStatus;
  failedCheckIds: CheckId[];
}

export interface GateRunner {
  mode: HarnessMode;
  modelIds: { generator: string | null; verifier: string | null };
  run(input: RunInput): Promise<RunOutput>;
}

export const HARNESS_FORMAT: Format = "wea360";

function gateInput(i: RunInput, runModelChecks: boolean): GateInput {
  return {
    candidateText: i.candidateText,
    languageCode: i.languageCode,
    format: HARNESS_FORMAT,
    source: { text: i.sourceText, facts: i.facts, alertTypeKey: i.alertTypeKey },
    alertId: null,
    alertVersion: null,
    runModelChecks,
    generatorModelId: null,
  };
}

const failed = (checks: CheckResult[]) => checks.filter((c) => c.status === "fail").map((c) => c.id);

function ruleChecks(i: RunInput, content: ContentBundle): CheckResult[] {
  const input = gateInput(i, false);
  return [...runSourceChecks(input), ...runRuleChecks(input, content)];
}

export function rulesOnlyRunner(content: ContentBundle): GateRunner {
  return {
    mode: "rules-only",
    modelIds: { generator: null, verifier: null },
    async run(i) {
      const checks = ruleChecks(i, content);
      const ro = rulesOnlyStatus(checks);
      return { status: ro, rulesOnlyStatus: ro, failedCheckIds: failed(checks) };
    },
  };
}

/** Model-layer check ids (contract CheckIdSchema) the fake model reports as passed. */
export const MOCK_MODEL_CHECK_IDS: CheckId[] = [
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

/** Deterministic fake model layer: every model check passes, so full-gate results equal the rules plus "model ran". */
export function mockAiRunner(content: ContentBundle): GateRunner {
  return {
    mode: "mock-ai",
    modelIds: { generator: "mock-generator", verifier: "mock-verifier" },
    async run(i) {
      const checks: CheckResult[] = [
        ...ruleChecks(i, content),
        ...MOCK_MODEL_CHECK_IDS.map((id) => ({ id, layer: "model" as const, status: "pass" as const, label: id, reason: "Mock model check (tests only)." })),
      ];
      return { status: decideStatus(checks), rulesOnlyStatus: rulesOnlyStatus(checks), failedCheckIds: failed(checks) };
    },
  };
}

/**
 * Live runner (spec 15.4): Lane A's runGate with runModelChecks true and the model-extracted facts.
 * `paceMs` waits between gate runs (optional; the CLI paces per model role with pacedLlmClient instead, which
 * skips cache hits). Skipped model rows make the case needs_human, never a silent pass.
 */
export function liveRunner(content: ContentBundle, llm: LlmClient, opts: { paceMs?: number; sleep?: (ms: number) => Promise<void> } = {}): GateRunner {
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  let first = true;
  return {
    mode: "live",
    modelIds: { generator: llm.generatorModel, verifier: llm.verifierModel },
    async run(i) {
      if (!first && opts.paceMs) await sleep(opts.paceMs);
      first = false;
      const core = await runGate(gateInput(i, true), { llm, content, now: () => new Date(), clientKey: null });
      return { status: core.status, rulesOnlyStatus: core.rulesOnlyStatus, failedCheckIds: failed(core.checks) };
    },
  };
}

export interface ComposedClean {
  items: CleanItem[];
  dropped: { id: string; status: GateStatus; reason: string }[];
}

/**
 * Spec 15.3 demo-language clean set: compose each English source with the LLM translator (wea360) and
 * keep only outputs whose gate status is passed_automated. Every dropped source is recorded with why.
 */
export async function composeCleanItems(
  sources: { id: string; alertTypeKey: string; sourceText: string; facts: AlertFacts | null }[],
  languageCode: string,
  content: ContentBundle,
  llm: LlmClient,
  opts: { paceMs?: number; sleep?: (ms: number) => Promise<void>; languageName?: string; stopReason?: () => string | null } = {},
): Promise<ComposedClean> {
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const items: CleanItem[] = [];
  const dropped: ComposedClean["dropped"] = [];
  for (const [n, src] of sources.entries()) {
    if (n > 0 && opts.paceMs) await sleep(opts.paceMs);
    const res = await composeLoop(
      { composeSource: src.sourceText, alertTypeKey: src.alertTypeKey, alertId: null, alertVersion: null, languageCode, format: HARNESS_FORMAT, sourceFacts: src.facts },
      { llm, content, now: () => new Date(), clientKey: null, languageName: opts.languageName },
    );
    const stop = opts.stopReason?.();
    if (stop) throw new HarnessStoppedError(stop, n);
    const text = res.final.candidateText;
    if (res.status === "passed_automated" && text.trim()) {
      items.push({ id: `${languageCode}:${src.id}`, alertTypeKey: src.alertTypeKey, sourceText: src.sourceText, cleanText: text });
    } else {
      const failedIds = failed(res.final.checks);
      dropped.push({ id: src.id, status: res.status, reason: res.note ?? (failedIds.length ? `failed: ${failedIds.join(", ")}` : res.status) });
    }
  }
  return { items, dropped };
}

export type RanCase = HarnessCase & { alertTypeKey: string; description: string; failedCheckIds: CheckId[] };

/** Resumable live runs: skip cases finished earlier, save each finished case, stop when the client gives up. */
export interface ResumeHooks {
  done?: (c: GeneratedCase) => RanCase | undefined;
  saved?: (c: GeneratedCase, r: RanCase) => void;
  /** Non-null: the last result is not trustworthy (e.g. still rate-limited); stop without saving it. */
  stopReason?: () => string | null;
}

export class HarnessStoppedError extends Error {
  constructor(
    readonly reason: string,
    readonly finished: number,
  ) {
    super(`Stopped: ${reason} Finished cases are saved; re-run the same command to resume.`);
    this.name = "HarnessStoppedError";
  }
}

/**
 * Runs every applied case (and every clean case) through the runner. Not-applicable corruption attempts
 * are recorded without a gate run (they never count in n). Order and results are deterministic for a
 * deterministic runner.
 */
export async function runCases(
  cases: GeneratedCase[],
  runner: GateRunner,
  languageCode: string,
  factsFor: (c: GeneratedCase) => AlertFacts | null,
  resume: ResumeHooks = {},
): Promise<RanCase[]> {
  const out: RanCase[] = [];
  for (const c of cases) {
    if (!c.applied) {
      out.push({ id: c.id, type: c.type, applied: false, text: c.text, status: "passed_automated", rulesOnlyStatus: "passed_automated", alertTypeKey: c.alertTypeKey, description: c.description, failedCheckIds: [] });
      continue;
    }
    const saved = resume.done?.(c);
    if (saved) {
      out.push(saved);
      continue;
    }
    const r = await runner.run({ candidateText: c.text, languageCode, sourceText: c.sourceText, alertTypeKey: c.alertTypeKey, facts: factsFor(c) });
    const note =
      c.type === "clean"
        ? r.status === "passed_automated"
          ? undefined
          : `Clean ${c.alertTypeKey} text was not passed (${r.status}; failed: ${r.failedCheckIds.join(", ") || "none"}).`
        : r.status === "passed_automated"
          ? `Seeded ${c.type} (${c.description}) on ${c.alertTypeKey} passed the gate.`
          : undefined;
    // A run cut short by rate limits must not record its degraded (needs_human) result; stop so it can resume.
    const stop = resume.stopReason?.();
    if (stop) throw new HarnessStoppedError(stop, out.length);
    const ran: RanCase = { id: c.id, type: c.type, applied: true, text: c.text, status: r.status, rulesOnlyStatus: r.rulesOnlyStatus, note, alertTypeKey: c.alertTypeKey, description: c.description, failedCheckIds: r.failedCheckIds };
    out.push(ran);
    resume.saved?.(c, ran);
  }
  return out;
}
