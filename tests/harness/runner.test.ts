import { describe, expect, it } from "vitest";
import { CorruptionTypeSchema, HarnessMetricsSchema, LanguageMetricsSchema } from "@/contracts";
import { loadFccTemplates } from "@/core/fcc";
import { buildCases, DEMO_SLOTS, fallbackFacts, fccCleanItems } from "@/core/harness/cases";
import { mockAiRunner, rulesOnlyRunner, runCases } from "@/core/harness/runner";
import { getGlossary, getLanguageConfig, getMustPreserve } from "@/core/languages";
import { buildLanguageMetrics } from "@/core/metrics";

// Real data only: the FCC template file and the research content files.
const templates = loadFccTemplates();
const vi = getLanguageConfig("vi")!;
const viGloss = getGlossary("vi");
const bundle = { language: vi, glossary: viGloss, mustPreserve: getMustPreserve() };
const items = fccCleanItems(templates, "vi");
const build = (seed: number, limit = 80) => buildCases(items, { language: vi, glossary: viGloss, factsFor: fallbackFacts, seed, limit });

describe("fccCleanItems (spec 15.3 Vietnamese set)", () => {
  it("pairs the filled English and Vietnamese FCC templates for every alert type", () => {
    expect(items.length).toBe(18);
    for (const it of items) {
      // Every template carries the sending agency; most also have a LOCATION slot (the earthquake one does not).
      expect(it.sourceText).toContain(DEMO_SLOTS["SENDING AGENCY"]);
      expect(it.sourceText).not.toMatch(/\[\s*(SENDING AGENCY|LOCATION|TIME|URL)\s*\]/);
      expect(it.cleanText).not.toMatch(/\[\s*URL\s*\]/);
      expect(it.cleanText).not.toBe(it.sourceText);
    }
  });
  it("never uses a template row flagged with a source issue (the missing Spanish Tornado Warning)", () => {
    const es = fccCleanItems(templates, "es");
    expect(es.find((i) => i.alertTypeKey === "tornado_warning")).toBeUndefined();
  });
});

describe("buildCases", () => {
  it("is deterministic: same seed gives the same cases, a different seed a different sample", () => {
    expect(build(13)).toEqual(build(13));
    const ids = (s: number) => build(s).filter((c) => c.type !== "clean" && c.applied).map((c) => c.id);
    expect(ids(13)).not.toEqual(ids(14));
  });
  it("keeps at most `limit` applied corruptions, every applicable type represented, every applied text changed", () => {
    const cases = build(13);
    const applied = cases.filter((c) => c.type !== "clean" && c.applied);
    expect(applied.length).toBeLessThanOrEqual(80);
    expect(applied.length).toBeGreaterThanOrEqual(40); // spec minimum
    for (const t of CorruptionTypeSchema.options) expect(applied.some((c) => c.type === t)).toBe(true);
    for (const c of applied) {
      const clean = cases.find((x) => x.id === `${c.cleanId}:clean`)!;
      expect(c.text).not.toBe(clean.text);
    }
    expect(cases.filter((c) => c.type === "clean").length).toBeGreaterThanOrEqual(10);
  });
  it("small limits still keep every type with an applicable case", () => {
    const applied = build(13, 8).filter((c) => c.type !== "clean" && c.applied);
    expect(applied.length).toBe(8);
    expect(new Set(applied.map((c) => c.type)).size).toBe(8);
  });
});

describe("runCases with the mock model layer", () => {
  it("excludes not-applicable attempts from n and produces contract-valid metrics", async () => {
    const cases = build(13);
    const ran = await runCases(cases, mockAiRunner(bundle), "vi", () => null);
    const m = buildLanguageMetrics("vi", "fcc_human", ran);
    expect(LanguageMetricsSchema.safeParse(m).success).toBe(true);
    const applied = cases.filter((c) => c.type !== "clean" && c.applied).length;
    expect(m.corrupted.overall.fullGate.n).toBe(applied);
    const na = cases.filter((c) => !c.applied).length;
    expect(Object.values(m.corrupted.byType).reduce((s, v) => s + v.notApplicable, 0)).toBe(na);
    const file = {
      metricsVersion: 1,
      placeholder: false,
      runAt: "2026-12-13T00:00:00.000Z",
      gitSha: "test",
      modelIds: { generator: "mock-generator", verifier: "mock-verifier" },
      languages: [m],
      method: "test",
      limitations: [],
    };
    expect(HarnessMetricsSchema.safeParse(file).success).toBe(true);
  });
  it("is deterministic end to end and never drops a miss", async () => {
    const a = await runCases(build(13), mockAiRunner(bundle), "vi", () => null);
    const b = await runCases(build(13), mockAiRunner(bundle), "vi", () => null);
    expect(a).toEqual(b);
    const m = buildLanguageMetrics("vi", "fcc_human", a);
    const passedSeeded = a.filter((c) => c.type !== "clean" && c.applied && c.status === "passed_automated").length;
    const caughtClean = a.filter((c) => c.type === "clean" && c.status !== "passed_automated").length;
    expect(m.misses.length).toBe(passedSeeded + caughtClean);
  });
  it("mock full-gate status equals the rules-only status when every model check passes", async () => {
    const ran = await runCases(build(13), mockAiRunner(bundle), "vi", () => null);
    for (const c of ran.filter((x) => x.applied)) expect(c.status).toBe(c.rulesOnlyStatus);
  });
});

describe("rules-only runner", () => {
  it("never claims a full-gate result: its status is the rules-only status", async () => {
    const ran = await runCases(build(13, 8), rulesOnlyRunner(bundle), "vi", () => null);
    for (const c of ran) expect(c.status).toBe(c.rulesOnlyStatus);
  });
});
