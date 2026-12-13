// The verification gate (BUILD_SPEC section 11): source, rule and model checks, runGate, the compose loop.
// Pure and isomorphic: no fs, no fetch, no server-only (the harness and the browser can import it).
// The LLM client is passed in; tokens are signed by the routes (src/core/security).
export type { ContentBundle, GateDeps, GateInput } from "./types";
export { CHECK_LABELS, FORMAT_LABELS, runRuleChecks, sourceLocations } from "./rules";
export { NO_INSTRUCTION_REASON, runSourceChecks } from "./source";
export { blockedBy, decideStatus, hashText, rulesOnlyStatus } from "./status";
export { normalize, tokenize } from "./text";
export { parseTimes } from "./times";
export {
  MODEL_CHECK_IDS,
  MODEL_FAILED_REASON,
  MODEL_RATE_LIMITED_REASON,
  modelFailedReason,
  MODEL_OFF_REASON,
  NO_FACTS_REASON,
  NO_KEY_REASON,
  extractSourceFacts,
  factNegation,
  factNumbers,
  factTime,
  runModelChecks,
  skipAll,
  type ModelChecksOutput,
} from "./model";
export { runGate, type GateCore } from "./run";
export { computeFactMatches, decideHazard, normFact, type FactMatchInputs, type HazardDecision, type HazardRule } from "./factMatch";
export {
  MAX_COMPOSE_ATTEMPTS,
  buildComposerPrompt,
  composeFromTemplate,
  composeLoop,
  composerLimit,
  feedbackFrom,
  noDraftGate,
  templateSlots,
  type ComposeAttemptCore,
  type ComposeCore,
  type ComposeInput,
  type TemplateSlots,
} from "./compose";
