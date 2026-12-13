// The verification gate (BUILD_SPEC section 11). A-008: source checks, rule checks, decideStatus, hashText.
// Model checks, extractSourceFacts and runGate are added in A-009/A-010.
// Pure and isomorphic: no fs, no fetch, no server-only (the harness and the browser can import it).
export type { ContentBundle, GateInput } from "./types";
export { CHECK_LABELS, FORMAT_LABELS, runRuleChecks, sourceLocations } from "./rules";
export { NO_INSTRUCTION_REASON, runSourceChecks } from "./source";
export { decideStatus, hashText, rulesOnlyStatus } from "./status";
export { normalize, tokenize } from "./text";
export { parseTimes } from "./times";
