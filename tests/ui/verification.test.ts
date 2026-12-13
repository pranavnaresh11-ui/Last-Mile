import { describe, expect, it } from "vitest";
import verifyFail from "@/contracts/fixtures/verify-fail.json";
import { GateResultSchema, GlossarySchema, LanguageConfigSchema, type AlertFacts } from "@/contracts";
import bnLang from "../../content/languages/bn.json";
import bnGloss from "../../content/glossary/bn.json";
import { groupChecks, highlight, mismatchedBackFacts, seedNaiveError } from "@/features/verification/logic";

const gate = GateResultSchema.parse(verifyFail);
const bnL = LanguageConfigSchema.parse(bnLang);
const bnG = GlossarySchema.parse(bnGloss);
const facts: AlertFacts = {
  hazard: "flash flood",
  locations: ["Queens County"],
  actions: [{ verb: "move", object: "higher ground", negated: false }, { verb: "drive", object: "flooded roads", negated: true }],
  directions: ["higher ground"],
  times: ["until 11:45 PM EDT"],
  numbers: ["11:45"],
};

describe("verification center logic", () => {
  it("groups checks in layer order and drops empty layers", () => {
    const groups = groupChecks(gate.checks);
    const order = ["source", "rule", "model", "export"];
    const seen = groups.map((g) => g.layer);
    expect([...seen].sort((a, b) => order.indexOf(a) - order.indexOf(b))).toEqual(seen);
    expect(groups.every((g) => g.checks.length > 0)).toBe(true);
    expect(groups.flatMap((g) => g.checks)).toHaveLength(gate.checks.length);
  });
  it("finds back-translation facts that differ, including a flipped negation", () => {
    const back: AlertFacts = {
      ...facts,
      locations: ["Kings County"],
      actions: [facts.actions[0]!, { verb: "drive", object: "flooded roads", negated: false }],
    };
    const m = mismatchedBackFacts(facts, back);
    expect(m).toContain("Kings County");
    expect(m).toContain("flooded roads");
    expect(m).not.toContain("higher ground");
    expect(mismatchedBackFacts(facts, facts)).toEqual([]);
    expect(mismatchedBackFacts(null, facts)).toEqual([]);
  });
  it("highlights case-insensitively, longest term first", () => {
    const segs = highlight("Drive on Flooded Roads now", ["flooded roads", "roads"]);
    expect(segs.filter((s) => s.mark).map((s) => s.text)).toEqual(["Flooded Roads"]);
    expect(segs.map((s) => s.text).join("")).toBe("Drive on Flooded Roads now");
    expect(highlight("abc", [])).toEqual([{ text: "abc", mark: false }]);
  });
  it("seeds remove_negation first, then reverse_direction", () => {
    const withNeg = "এখনই উঁচু স্থানে যান। প্লাবিত রাস্তায় গাড়ি চালাবেন না।";
    expect(seedNaiveError(withNeg, bnL, bnG, facts)?.type).toBe("remove_negation");
    const noNeg = "এখনই উঁচু স্থানে যান।";
    const r = seedNaiveError(noNeg, bnL, bnG, facts);
    expect(r?.type).toBe("reverse_direction");
    expect(r?.text).toContain("নিচু স্থানে");
    expect(seedNaiveError("Queens County", bnL, bnG, facts)).toBeNull();
  });
});
