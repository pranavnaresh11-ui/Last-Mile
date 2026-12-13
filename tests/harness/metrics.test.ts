import { describe, expect, it } from "vitest";
import { HarnessMetricsSchema, LanguageMetricsSchema, type HarnessMetrics, type LanguageMetrics } from "@/contracts";
import {
  ablationNarrative,
  ablationRows,
  badgeTooltip,
  buildLanguageMetrics,
  languageMetricsFor,
  supportBadge,
  toRate,
  wilson,
  type HarnessCase,
} from "@/core/metrics";

describe("wilson (spec 15.5)", () => {
  it("k=40 n=40: lower bound about 0.912, upper 1", () => {
    const w = wilson(40, 40);
    expect(w.rate).toBe(1);
    expect(w.low).toBeCloseTo(0.91236, 4);
    expect(w.high).toBe(1);
  });
  it("k=0 n=10: [0, about 0.278]", () => {
    const w = wilson(0, 10);
    expect(w.rate).toBe(0);
    expect(w.low).toBe(0);
    expect(w.high).toBeCloseTo(0.27754, 4);
  });
  it("n=0 gives nulls", () => {
    expect(wilson(0, 0)).toEqual({ rate: null, low: null, high: null });
  });
  it("k=5 n=10 is symmetric around 0.5 (hand-computed 0.2366 to 0.7634)", () => {
    const w = wilson(5, 10);
    expect(w.low).toBeCloseTo(0.23659, 4);
    expect(w.high).toBeCloseTo(0.76341, 4);
  });
  it("k=1 n=1 stays inside [0,1]", () => {
    const w = wilson(1, 1);
    expect(w.low!).toBeGreaterThanOrEqual(0);
    expect(w.high).toBe(1);
    expect(w.low).toBeCloseTo(0.20654, 4);
  });
});

describe("toRate", () => {
  it("wraps wilson into the contract shape", () => {
    expect(toRate(0, 0)).toEqual({ k: 0, n: 0, rate: null, ciLow: null, ciHigh: null });
    expect(toRate(40, 40).ciLow).toBeCloseTo(0.91236, 4);
  });
  it("refuses impossible counts", () => {
    expect(() => toRate(3, 2)).toThrow(RangeError);
    expect(() => toRate(-1, 2)).toThrow(RangeError);
    expect(() => toRate(1.5, 2)).toThrow(RangeError);
  });
});

const c = (id: string, type: HarnessCase["type"], status: HarnessCase["status"], rulesOnlyStatus: HarnessCase["status"], applied = true): HarnessCase => ({
  id,
  type,
  applied,
  text: `text ${id}`,
  status,
  rulesOnlyStatus,
});

describe("buildLanguageMetrics", () => {
  const cases: HarnessCase[] = [
    c("n1", "remove_negation", "failed", "failed"),
    c("n2", "remove_negation", "failed", "passed_automated"), // AI caught what rules missed
    c("n3", "remove_negation", "passed_automated", "passed_automated"), // miss
    c("n4", "remove_negation", "passed_automated", "passed_automated", false), // not applicable: excluded from n
    c("t1", "change_time", "needs_human", "failed"),
    c("k1", "clean", "passed_automated", "passed_automated"),
    c("k2", "clean", "needs_human", "passed_automated"), // false alarm + needs human
    c("k3", "clean", "failed", "failed"), // false alarm
  ];
  const m = buildLanguageMetrics("vi", "fcc_human", cases);

  it("matches the contract schema", () => {
    expect(LanguageMetricsSchema.safeParse(m).success).toBe(true);
  });
  it("counts caught over applied cases only", () => {
    expect(m.corrupted.overall.fullGate).toMatchObject({ k: 3, n: 4 });
    expect(m.corrupted.overall.rulesOnly).toMatchObject({ k: 2, n: 4 });
    expect(m.corrupted.byType.remove_negation).toMatchObject({ notApplicable: 1, fullGate: { k: 2, n: 3 }, rulesOnly: { k: 1, n: 3 } });
    expect(m.corrupted.byType.change_time).toMatchObject({ notApplicable: 0, fullGate: { k: 1, n: 1 } });
    expect(m.corrupted.byType.change_location).toBeUndefined();
  });
  it("counts clean false alarms and needs_human", () => {
    expect(m.clean.n).toBe(3);
    expect(m.clean.falseAlarms.fullGate).toMatchObject({ k: 2, n: 3 });
    expect(m.clean.falseAlarms.rulesOnly).toMatchObject({ k: 1, n: 3 });
    expect(m.needsHumanCount).toBe(1);
  });
  it("keeps every miss and every false alarm", () => {
    expect(m.misses.map((x) => [x.caseId, x.type])).toEqual([
      ["n3", "remove_negation"],
      ["k2", "clean_false_alarm"],
      ["k3", "clean_false_alarm"],
    ]);
  });
  it("all-pass and all-fail edges", () => {
    const allCaught = buildLanguageMetrics("bn", "model_passed_unreviewed", [c("a", "change_number", "failed", "failed")]);
    expect(allCaught.corrupted.overall.fullGate.rate).toBe(1);
    expect(allCaught.misses).toEqual([]);
    const allMissed = buildLanguageMetrics("bn", "model_passed_unreviewed", [c("a", "change_number", "passed_automated", "passed_automated")]);
    expect(allMissed.corrupted.overall.fullGate.rate).toBe(0);
    expect(allMissed.misses).toHaveLength(1);
  });
  it("empty input gives null rates, not zeros", () => {
    const e = buildLanguageMetrics("bn", "model_passed_unreviewed", []);
    expect(e.corrupted.overall.fullGate.rate).toBeNull();
    expect(e.clean.falseAlarms.fullGate.rate).toBeNull();
  });
  it("ablation rows and narrative come from the numbers", () => {
    const rows = ablationRows(m);
    const neg = rows.find((r) => r.type === "remove_negation")!;
    expect(neg.aiAddsPoints).toBeCloseTo(33.3, 1);
    expect(rows.at(-1)!.type).toBe("clean_false_alarms");
    // rules caught 2 of the 3 the full gate caught: 0.67 < 0.8
    expect(ablationNarrative(m)).toMatch(/AI check catches/);
    const rulesHeavy = buildLanguageMetrics("vi", "fcc_human", [c("a", "change_time", "failed", "failed")]);
    expect(ablationNarrative(rulesHeavy)).toMatch(/deterministic rules do most of the work/);
    expect(ablationNarrative(buildLanguageMetrics("vi", "fcc_human", []))).toBeNull();
  });
});

const info = (neg: number, gloss: number) => ({
  negationMarkers: { count: neg, sourced: neg },
  glossary: { total: gloss, sourced: gloss, needsReview: 0 },
});

function metricsWith(answerKey: LanguageMetrics["answerKey"], corruptedN: number, cleanN: number): LanguageMetrics {
  const cases: HarnessCase[] = [];
  for (let i = 0; i < corruptedN; i++) cases.push(c(`x${i}`, "remove_negation", "failed", "failed"));
  for (let i = 0; i < cleanN; i++) cases.push(c(`k${i}`, "clean", "passed_automated", "passed_automated"));
  return buildLanguageMetrics("vi", answerKey, cases);
}

describe("supportBadge (spec 15.6)", () => {
  it("no config → untested", () => {
    expect(supportBadge(null, null).level).toBe("untested");
  });
  it("config with >=5 sourced glossary entries but no run → partly tested, not measured", () => {
    const b = supportBadge(info(6, 13), null);
    expect(b.level).toBe("partly_tested");
    expect(b.measured).toBe(false);
    expect(badgeTooltip(b)).toMatch(/^Not yet measured/);
  });
  it("config with <5 glossary entries and no run → untested", () => {
    expect(supportBadge(info(1, 4), null).level).toBe("untested");
  });
  it("a run with n>=10 makes it partly tested even with a thin glossary", () => {
    expect(supportBadge(info(1, 2), metricsWith("model_passed_unreviewed", 10, 0)).level).toBe("partly_tested");
  });
  it("all five conditions → tested", () => {
    const b = supportBadge(info(1, 10), metricsWith("fcc_human", 40, 10));
    expect(b.level).toBe("tested");
    expect(b.conditions.every((x) => x.met)).toBe(true);
  });
  it("machine answer key can never be tested", () => {
    expect(supportBadge(info(5, 30), metricsWith("model_passed_unreviewed", 80, 20)).level).toBe("partly_tested");
  });
  it("each threshold is exact (39 seeded, 9 clean, 0 negation, 9 glossary all fall short)", () => {
    expect(supportBadge(info(1, 10), metricsWith("fcc_human", 39, 10)).level).toBe("partly_tested");
    expect(supportBadge(info(1, 10), metricsWith("fcc_human", 40, 9)).level).toBe("partly_tested");
    expect(supportBadge(info(0, 10), metricsWith("fcc_human", 40, 10)).level).toBe("partly_tested");
    expect(supportBadge(info(1, 9), metricsWith("fcc_human", 40, 10)).level).toBe("partly_tested");
  });
  it("placeholder metrics never count", () => {
    const fake: HarnessMetrics = {
      metricsVersion: 1,
      placeholder: true,
      runAt: "2026-12-13T00:00:00Z",
      gitSha: "x",
      modelIds: { generator: null, verifier: null },
      languages: [metricsWith("fcc_human", 40, 10)],
      method: "",
      limitations: [],
    };
    expect(HarnessMetricsSchema.safeParse(fake).success).toBe(true);
    expect(languageMetricsFor(fake, "vi")).toBeNull();
    expect(languageMetricsFor({ ...fake, placeholder: false }, "vi")?.languageCode).toBe("vi");
    expect(languageMetricsFor(null, "vi")).toBeNull();
  });
});
