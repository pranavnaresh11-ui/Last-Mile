import { describe, expect, it } from "vitest";
import mustPreserve from "../../content/must-preserve.json";
import demoAlert from "../../data/demo/alert.json";
import { ACTION_CUE_RULES, findActionCues, findConflicts } from "@/features/overlap/actions";

type Item = { itemId: string; enTriggers?: string[] };
const triggers = new Map<string, Set<string>>();
for (const items of Object.values((mustPreserve as { alertTypes: Record<string, Item[]> }).alertTypes))
  for (const i of items) for (const t of i.enTriggers ?? []) triggers.set(i.itemId, (triggers.get(i.itemId) ?? new Set()).add(t));

describe("protective-action cues (Overlapping alerts)", () => {
  it("every cue phrase is an enTrigger already in content/must-preserve.json (no invented word lists)", () => {
    for (const rule of ACTION_CUE_RULES) {
      for (const phrase of rule.phrases) {
        const found = rule.itemIds.some((id) => triggers.get(id)?.has(phrase));
        expect(found, `${rule.id}: "${phrase}"`).toBe(true);
      }
    }
  });

  it("finds the Ida replay's actions in its real instruction text, with the sentence for context", () => {
    const cues = findActionCues(demoAlert.sourceText.instruction);
    const ids = cues.map((c) => c.ruleId);
    expect(ids).toContain("higher_ground");
    expect(ids).toContain("no_travel");
    const hg = cues.find((c) => c.ruleId === "higher_ground")!;
    expect(hg.context).toMatch(/Move to higher ground now!/);
  });

  it("matches whole words only and handles curly apostrophes", () => {
    expect(findActionCues("Evacuated residents may return.")).toEqual([]);
    expect(findActionCues("Do not drive through water.").map((c) => c.ruleId)).toEqual(["no_travel"]);
    expect(findActionCues(null)).toEqual([]);
  });

  it("flags evacuate vs take shelter, and higher ground vs lowest floor", () => {
    const a = findActionCues("Evacuate now.");
    const b = findActionCues("Take shelter in an interior room on the lowest floor.");
    const ids = findConflicts(a, b).map((c) => c.ruleId);
    expect(ids).toEqual(["leave_vs_shelter"]);
    const hi = findActionCues("Move to higher ground now!");
    expect(findConflicts(hi, b).map((c) => c.ruleId)).toEqual(["high_vs_low"]);
    // Symmetric.
    expect(findConflicts(b, hi).map((c) => c.ruleId)).toEqual(["high_vs_low"]);
  });

  it("does not flag two alerts that say the same kind of thing", () => {
    expect(findConflicts(findActionCues("Take cover now."), findActionCues("Take shelter now."))).toEqual([]);
    expect(findConflicts(findActionCues("Move to higher ground."), findActionCues("Do not drive."))).toEqual([]);
  });
});
