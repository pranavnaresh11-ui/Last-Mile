// runGate (BUILD_SPEC 11.1): source checks -> rule checks -> model checks. Isomorphic.
// Tokens are added by the server routes (src/core/security), never here.
import { CONTRACT_VERSION, type GateResult } from "@/contracts";
import { countText } from "@/core/limits";
import { runModelChecks } from "./model";
import { runRuleChecks } from "./rules";
import { runSourceChecks } from "./source";
import { blockedBy, decideStatus, hashText, rulesOnlyStatus } from "./status";
import type { GateDeps, GateInput } from "./types";

export type GateCore = Omit<GateResult, "token" | "cached" | "precomputed">;

export async function runGate(input: GateInput, deps: GateDeps): Promise<GateCore> {
  const source = runSourceChecks(input);
  const rules = runRuleChecks(input, deps.content);
  const model = await runModelChecks(input, deps);
  const checks = [...source, ...rules, ...model.checks];
  return {
    contractVersion: CONTRACT_VERSION,
    status: decideStatus(checks),
    blockedBy: blockedBy(checks),
    rulesOnlyStatus: rulesOnlyStatus(checks),
    checks,
    candidateText: input.candidateText,
    textHash: hashText(input.candidateText),
    languageCode: input.languageCode,
    format: input.format,
    alertId: input.alertId,
    alertVersion: input.alertVersion,
    sourceFacts: input.source.facts,
    backTranslation: model.backTranslation,
    backFacts: model.backFacts,
    ...(model.factMatches ? { factMatches: model.factMatches } : {}),
    charCount: countText(input.candidateText, input.format),
    modelIds: {
      generator: input.generatorModelId,
      verifier: model.ran ? (model.verifierModelUsed ?? deps.llm?.verifierModel ?? null) : null,
      extractor: input.source.facts ? (input.source.factsModelId ?? null) : null,
    },
    checkedAt: deps.now().toISOString(),
  };
}
