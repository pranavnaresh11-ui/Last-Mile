import type { AlertFacts, CorruptionType, GateResult, Glossary, LanguageConfig } from "@/contracts";
import { applyCorruption, type CorruptionResult } from "@/core/harness/corrupt";

export const EMPTY_FACTS: AlertFacts = { hazard: "", locations: [], actions: [], directions: [], times: [], numbers: [] };

/** One-click ways to break a translation (spec 16.9: "Try removing a 'do not' or flipping a direction"). */
export const BREAKERS: { type: CorruptionType; label: string }[] = [
  { type: "remove_negation", label: 'Remove a "do not"' },
  { type: "reverse_direction", label: "Flip a direction" },
  { type: "change_time", label: "Change the time" },
  { type: "change_number", label: "Change a number" },
  { type: "change_location", label: "Swap a place" },
];

/**
 * Applies one seeded error with the sourced word lists. Places come from the last server check's source facts
 * (if any); without them "Swap a place" reports that it is not applicable instead of guessing.
 */
export function breakIt(
  text: string,
  type: CorruptionType,
  config: LanguageConfig,
  glossary: Glossary | null,
  facts: AlertFacts | null,
  seed: number,
): CorruptionResult {
  return applyCorruption(text, type, { language: config, glossary, sourceFacts: facts ?? EMPTY_FACTS, otherCleanTexts: [], seed });
}

/** True when every model check was skipped, so only the rules ran (spec 16.9 "model checks unavailable"). */
export function modelChecksSkipped(g: Pick<GateResult, "checks">): boolean {
  const model = g.checks.filter((c) => c.layer === "model");
  return model.length > 0 && model.every((c) => c.status === "skip");
}

export const RATE_LIMIT_MESSAGE = "Too many checks from this connection. Wait a minute and try again.";
export const NOT_STORED = "Nothing you type here is stored.";
