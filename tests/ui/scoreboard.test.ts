import { describe, expect, it } from "vitest";
import type { HarnessMetrics, LanguageMetrics } from "@/contracts";
import { HarnessMetricsSchema } from "@/contracts";
import metricsFixture from "@/contracts/fixtures/metrics.json";
import { caseFileCode, parseHarnessCases, type HarnessCaseRow } from "@/features/scoreboard/cases";
import { buildScoreboard, draftCountsFor, formatRate, HARNESS_COMMAND, sharedSet, translatorFor } from "@/features/scoreboard/scoreboard";

// Fixture data only: these numbers are test inputs, never shown in the app.
const rate = (k: number, n: number) => ({ k, n, rate: n ? k / n : null, ciLow: null, ciHigh: null });

function lang(code: string, answerKey: LanguageMetrics["answerKey"], o: { cleanN: number; fa: number; faRules: number; caught: number; n: number }): LanguageMetrics {
  return {
    languageCode: code,
    answerKey,
    corrupted: { overall: { fullGate: rate(o.caught, o.n), rulesOnly: rate(o.caught - 1, o.n) }, byType: {} },
    clean: { n: o.cleanN, falseAlarms: { fullGate: rate(o.fa, o.cleanN), rulesOnly: rate(o.faRules, o.cleanN) } },
    needsHumanCount: 1,
    misses: [],
  };
}

const metrics: HarnessMetrics = HarnessMetricsSchema.parse({
  metricsVersion: 1,
  placeholder: false,
  runAt: "2026-12-13T10:00:00Z",
  gitSha: "abcdef1234567",
  modelIds: { generator: "gen-model-x", verifier: "groq:openai/check-y" },
  languages: [lang("bn", "model_passed_unreviewed", { cleanN: 10, fa: 0, faRules: 1, caught: 38, n: 40 }), lang("vi", "fcc_human", { cleanN: 18, fa: 3, faRules: 2, caught: 40, n: 40 })],
  method: "fixture",
  limitations: ["Bengali: clean texts are machine translations that passed our checks; they were not reviewed by a professional translator. 9 of 19 composed drafts did not pass and were dropped."],
});

const name = (c: string) => ({ bn: "Bengali", vi: "Vietnamese" })[c] ?? c;

const clean = (code: string, key: string, status: HarnessCaseRow["status"], id = `${code}:${key}:clean`): HarnessCaseRow => ({
  id,
  type: "clean",
  applied: true,
  status,
  rulesOnlyStatus: status,
  alertTypeKey: key,
});

describe("not measured", () => {
  it("missing file, placeholder fixture, and empty runs all say not measured", () => {
    expect(buildScoreboard(null, {}, name)).toEqual({ state: "not_measured", reason: "missing" });
    expect(buildScoreboard(HarnessMetricsSchema.parse(metricsFixture), {}, name)).toEqual({ state: "not_measured", reason: "placeholder" });
    expect(buildScoreboard({ ...metrics, languages: [] }, {}, name)).toEqual({ state: "not_measured", reason: "empty" });
  });
  it("names the real harness command", () => {
    expect(HARNESS_COMMAND).toMatch(/pnpm harness --lang vi,bn --limit 80 --seed 13 --mode live --write-metrics$/);
  });
});

describe("translators", () => {
  it("maps answer keys to translators, keyed by model id for the AI translator", () => {
    expect(translatorFor("fcc_human", "gen").key).toBe("fcc_template");
    expect(translatorFor("model_passed_unreviewed", "gen").key).toBe("llm:gen");
    expect(translatorFor("model_passed_unreviewed", null).modelId).toBeNull();
  });
});

describe("measured board", () => {
  const board = buildScoreboard(metrics, {}, name);
  if (board.state !== "measured") throw new Error("expected measured");

  it("orders FCC templates before the AI translator and groups by translator", () => {
    expect(board.groups.map((g) => g.translator.key)).toEqual(["fcc_template", "llm:gen-model-x"]);
  });

  it("clean pass = clean n minus false alarms, with a Wilson interval", () => {
    const vi = board.rows.find((r) => r.languageCode === "vi")!;
    expect(vi.cleanPassed.k).toBe(15);
    expect(vi.cleanPassed.n).toBe(18);
    expect(vi.cleanPassed.ciLow).toBeGreaterThan(0.5);
    expect(vi.cleanPassed.ciHigh).toBeLessThan(1);
    expect(vi.cleanPassedRulesOnly.k).toBe(16);
    expect(vi.drafts).toBeNull();
  });

  it("reads composed-draft counts for the AI translator from the run's own note", () => {
    const bn = board.rows.find((r) => r.languageCode === "bn")!;
    expect(bn.drafts).toMatchObject({ total: 19, dropped: 9 });
    expect(bn.drafts!.passedWhenComposed.k).toBe(10);
    expect(draftCountsFor(["Bengali: nothing about drafts."], "Bengali")).toBeNull();
    expect(draftCountsFor(metrics.limitations, "Hindi")).toBeNull();
  });

  it("lists languages without a per-case file and skips the shared table", () => {
    expect(board.shared).toBeNull();
    expect(board.missingCaseFiles).toEqual(["vi", "bn"]);
  });

  it("Wilson: 40/40 has a lower bound near 0.912", () => {
    const b = buildScoreboard({ ...metrics, languages: [lang("vi", "fcc_human", { cleanN: 40, fa: 0, faRules: 0, caught: 40, n: 40 })] }, {}, name);
    if (b.state !== "measured") throw new Error("expected measured");
    expect(b.rows[0]!.cleanPassed.ciLow).toBeCloseTo(0.912, 2);
  });
});

describe("shared set", () => {
  const board = buildScoreboard(
    metrics,
    {
      vi: [clean("vi", "a", "passed_automated"), clean("vi", "b", "failed"), clean("vi", "c", "passed_automated")],
      bn: [clean("bn", "a", "passed_automated"), clean("bn", "b", "passed_automated"), clean("bn", "b", "failed", "bn:demo-alert:clean")],
    },
    name,
  );
  if (board.state !== "measured") throw new Error("expected measured");
  const s = board.shared!;

  it("compares only alert types both columns answered from the same English template", () => {
    expect(s.allTypes).toEqual(["a", "b", "c"]);
    expect(s.sharedTypes).toEqual(["a", "b"]);
    expect(s.status.c).toEqual({ vi: "passed_automated", bn: null });
  });

  it("ignores the demo-alert clean case (a different English source)", () => {
    expect(s.status.b!.bn).toBe("passed_automated");
  });

  it("shared pass rate counts only shared types", () => {
    const vi = s.columns.find((c) => c.languageCode === "vi")!;
    const bn = s.columns.find((c) => c.languageCode === "bn")!;
    expect([vi.sharedPassed.k, vi.sharedPassed.n]).toEqual([1, 2]);
    expect([bn.sharedPassed.k, bn.sharedPassed.n]).toEqual([2, 2]);
  });

  it("needs at least two languages with case files", () => {
    expect(sharedSet(board.rows, { vi: [clean("vi", "a", "passed_automated")] })).toBeNull();
  });
});

describe("case files", () => {
  it("accepts only cases-<code>.json names", () => {
    expect(caseFileCode("cases-vi.json")).toBe("vi");
    expect(caseFileCode("cases-zh-Hans.json")).toBe("zh-Hans");
    expect(caseFileCode("cases-../x.json")).toBeNull();
    expect(caseFileCode("dev-rules-only-cases-vi.json")).toBeNull();
  });
  it("parses valid rows and rejects anything else", () => {
    expect(parseHarnessCases("missing")).toBeNull();
    expect(parseHarnessCases("{")).toBeNull();
    expect(parseHarnessCases('[{"id":1}]')).toBeNull();
    expect(parseHarnessCases(JSON.stringify([clean("vi", "a", "failed")]))).toHaveLength(1);
  });
});

describe("formatRate", () => {
  it("shows k/n with a truncated percent and CI; n = 0 is not measured", () => {
    expect(formatRate({ k: 39, n: 40, rate: 0.975, ciLow: 0.8712, ciHigh: 0.9956 })).toBe("39/40 (97.5%, 95% CI 87.1–99.6%)");
    expect(formatRate({ k: 0, n: 0, rate: null, ciLow: null, ciHigh: null })).toBe("not measured (n = 0)");
  });
});
