// Source checks (BUILD_SPEC 11.2). Pure.
import type { CheckResult } from "@/contracts";
import { CHECK_LABELS } from "./rules";
import type { GateInput } from "./types";

export const NO_INSTRUCTION_REASON = "This alert states no protective action. Last Mile will not invent one.";
// No-facts fallback. Includes the FCC template imperatives ("Drop, Cover, Hold On", "Protect yourself",
// "Slow down or delay travel", "contact police") found by the B-009 rules-only run (02:20 AUDIT).
const IMPERATIVE_CUES =
  /(?<![\p{L}])(move|go|seek|take|stay|turn|avoid|do not|don't|evacuate|shelter|leave|get|drop|cover|hold on|protect|slow down|delay|be ready|remain|contact|call|check)(?![\p{L}])/iu;

export function runSourceChecks(input: GateInput): CheckResult[] {
  const facts = input.source.facts;
  const hasAction = facts ? facts.actions.length > 0 : IMPERATIVE_CUES.test(input.source.text);
  const how = facts ? "from the extracted facts" : "from English action words in the original";
  return [
    {
      id: "source_has_instruction",
      layer: "source",
      status: hasAction ? "pass" : "fail",
      label: CHECK_LABELS.source_has_instruction,
      reason: hasAction ? `The original tells people what to do (${how}).` : NO_INSTRUCTION_REASON,
      detail: { method: facts ? "facts" : "regex" },
    },
  ];
}
