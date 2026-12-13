import type { AlertFacts, CorruptionType, GateResult, Glossary, LanguageConfig } from "@/contracts";
import { addHour, applyCorruption, type CorruptionResult } from "@/core/harness/corrupt";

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
  const ctx = { language: config, glossary, sourceFacts: facts ?? EMPTY_FACTS, otherCleanTexts: [], seed };
  const r = applyCorruption(text, type, ctx);
  return !r.applied && type === "change_time" ? (changeCompactTime(text, config) ?? r) : r;
}

/** Times written without a colon ("1130 PM"): the shared time finder only reads H:MM or a bare hour, so handle HMM/HHMM next to AM/PM here. */
function changeCompactTime(text: string, config: LanguageConfig): CorruptionResult | null {
  const ampm = ["AM", "PM", "A.M.", "P.M.", ...(config.amPm?.am ?? []), ...(config.amPm?.pm ?? [])]
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|");
  const m = new RegExp(`(?<![0-9:])(\\d{1,2})(\\d{2})(?![0-9:])(?=\\s*(?:${ampm})(?!\\p{L}))`, "iu").exec(text);
  if (!m || m.index === undefined || Number(m[1]) < 1 || Number(m[1]) > 12 || Number(m[2]) > 59) return null;
  const hour = addHour(Number(m[1]), true);
  const replacement = `${hour}${m[2]}`;
  return { text: text.slice(0, m.index) + replacement + text.slice(m.index + m[0].length), applied: true, description: `Changed time: "${m[0]}" became "${replacement}".` };
}

/** True when every model check was skipped, so only the rules ran (spec 16.9 "model checks unavailable"). */
export function modelChecksSkipped(g: Pick<GateResult, "checks">): boolean {
  const model = g.checks.filter((c) => c.layer === "model");
  return model.length > 0 && model.every((c) => c.status === "skip");
}

export const RATE_LIMIT_MESSAGE = "Too many checks from this connection. Wait a minute and try again.";
export const NOT_STORED = "Nothing you type here is stored.";
