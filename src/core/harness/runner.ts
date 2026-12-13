// Harness gate runners (BUILD_SPEC 15.4, task B-009). The runner calls the gate in-process, never over HTTP.
// Three modes:
//   rules-only: source + rule layers only (no model calls). Its "status" is the rules-only status; the
//               full-gate status needs model checks, so rules-only runs never produce a metrics file.
//   mock-ai:    rules plus a deterministic fake model layer (every model check passes). Tests only.
//   live:       Lane A's full gate (runGate, A-010) with real Gemini calls. Not available until A-010 lands.
import type { AlertFacts, CheckId, CheckResult, Format, GateStatus } from "@/contracts";
import { decideStatus, rulesOnlyStatus, runRuleChecks, runSourceChecks } from "@/core/gate";
import type { ContentBundle, GateInput } from "@/core/gate/types";
import type { HarnessCase } from "@/core/metrics";
import type { GeneratedCase } from "./cases";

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
 * Runs every applied case (and every clean case) through the runner. Not-applicable corruption attempts
 * are recorded without a gate run (they never count in n). Order and results are deterministic for a
 * deterministic runner.
 */
export async function runCases(
  cases: GeneratedCase[],
  runner: GateRunner,
  languageCode: string,
  factsFor: (c: GeneratedCase) => AlertFacts | null,
): Promise<(HarnessCase & { alertTypeKey: string; description: string; failedCheckIds: CheckId[] })[]> {
  const out: (HarnessCase & { alertTypeKey: string; description: string; failedCheckIds: CheckId[] })[] = [];
  for (const c of cases) {
    if (!c.applied) {
      out.push({ id: c.id, type: c.type, applied: false, text: c.text, status: "passed_automated", rulesOnlyStatus: "passed_automated", alertTypeKey: c.alertTypeKey, description: c.description, failedCheckIds: [] });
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
    out.push({ id: c.id, type: c.type, applied: true, text: c.text, status: r.status, rulesOnlyStatus: r.rulesOnlyStatus, note, alertTypeKey: c.alertTypeKey, description: c.description, failedCheckIds: r.failedCheckIds });
  }
  return out;
}
