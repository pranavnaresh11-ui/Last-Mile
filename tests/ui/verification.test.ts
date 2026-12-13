import { describe, expect, it } from "vitest";
import verifyFail from "@/contracts/fixtures/verify-fail.json";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { GateResultSchema, GlossarySchema, LanguageConfigSchema, type AlertFacts, type CheckResult } from "@/contracts";
import { CheckRows } from "@/features/verification/CheckRows";
import bnLang from "../../content/languages/bn.json";
import bnGloss from "../../content/glossary/bn.json";
import { couldNotRun, couldNotRunSummary, groupChecks, highlight, mismatchedBackFacts, rowWord, seedNaiveError } from "@/features/verification/logic";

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

describe("model rows that could not run (A-013 skip reasons)", () => {
  const RATE =
    "Model check could not run: the checker model's provider was rate-limiting requests (HTTP 429). This row is not counted as a pass.";
  const FAILED =
    "Model check could not run: the checker model returned no answer (timeout, error or incomplete output). This row is not counted as a pass.";
  const OLD = "Model check could not run.";
  const row = (id: CheckResult["id"], status: CheckResult["status"], reason: string, layer: CheckResult["layer"] = "model"): CheckResult => ({
    id,
    layer,
    status,
    label: id,
    reason,
  });

  it("the new 429 and no-answer reasons and the old stored short text all read as Could not run", () => {
    for (const reason of [RATE, FAILED, OLD, "model check unavailable (no API key)", "model check skipped: daily model call budget reached"]) {
      const c = row("back_translation", "skip", reason);
      expect(couldNotRun(c)).toBe(true);
      expect(rowWord(c)).toBe("Could not run");
    }
  });

  it("is never a pass, a fail, or a plain skip", () => {
    expect(couldNotRun(row("back_translation", "pass", "Matches."))).toBe(false);
    expect(couldNotRun(row("back_translation", "fail", "Direction reversed."))).toBe(false);
    expect(rowWord(row("back_translation", "pass", "Matches."))).toBe("Passed");
    expect(rowWord(row("back_translation", "fail", "x"))).toBe("Failed");
    // "Not requested" and ordinary rule skips stay "Skipped".
    expect(rowWord(row("back_translation", "skip", "Model checks were not requested for this run."))).toBe("Skipped");
    expect(rowWord(row("glossary", "skip", "No glossary yet for this language.", "rule"))).toBe("Skipped");
  });

  it("summarises how many could not run and why, and says they are not passes", () => {
    const checks = [row("back_translation", "skip", RATE), row("fact_negation", "skip", RATE), row("glossary", "pass", "ok", "rule")];
    expect(couldNotRunSummary(checks)).toBe("2 checks could not run (the checker's provider was rate-limiting requests). They are not counted as passes.");
    expect(couldNotRunSummary([row("back_translation", "skip", OLD)])).toBe("1 check could not run. It is not counted as a pass.");
    expect(couldNotRunSummary([row("back_translation", "skip", RATE), row("fact_hazard", "skip", FAILED)])).toMatch(/^2 checks could not run \(1 because .*rate-limiting/);
    expect(couldNotRunSummary([row("glossary", "pass", "ok", "rule")])).toBeNull();
  });

  it("CheckRows renders a could-not-run row with its own status and the reason", () => {
    const html = renderToStaticMarkup(
      createElement(CheckRows, { checks: [row("back_translation", "skip", OLD), row("fact_hazard", "skip", RATE), row("glossary", "pass", "Terms match.", "rule")] }),
    );
    expect(html.match(/data-row-status="could_not_run"/g)).toHaveLength(2);
    expect(html).toContain('data-row-status="pass"');
    expect(html.match(/Could not run</g)).toHaveLength(2);
    expect(html).toContain("rate-limiting requests (HTTP 429)");
    expect(html).not.toMatch(/Skipped</);
  });
});
