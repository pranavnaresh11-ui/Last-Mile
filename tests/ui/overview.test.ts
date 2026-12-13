import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import metricsFixture from "@/contracts/fixtures/metrics.json";
import { HarnessMetricsSchema, type LanguageMetrics } from "@/contracts";
import { measuredLanguages, pct, rateSentence } from "@/features/honesty/metricsView";
import { operationsSummary } from "@/features/overview/operations";
import { PLANNED } from "@/features/overview/planned";

const rate = (k: number, n: number, lo: number, hi: number) => ({ k, n, rate: n ? k / n : null, ciLow: lo, ciHigh: hi });

describe("metrics headline", () => {
  it("never shows the placeholder fixture as measured", () => {
    expect(measuredLanguages(HarnessMetricsSchema.parse(metricsFixture))).toEqual([]);
    expect(measuredLanguages(null)).toEqual([]);
  });
  it("rounds down, never up", () => {
    expect(pct(0.9999)).toBe("99.9%");
    expect(pct(39 / 40)).toBe("97.5%");
  });
  it("writes the 16.8 sentence with the interval", () => {
    expect(rateSentence("Caught", "seeded errors", rate(39, 40, 0.871, 0.995))).toBe("Caught 39 of 40 seeded errors (97.5%, 95% CI 87.1 to 99.5%).");
    expect(rateSentence("Caught", "seeded errors", { k: 0, n: 0, rate: null, ciLow: null, ciHigh: null })).toBeNull();
  });
  it("keeps a real run with cases", () => {
    const l = { languageCode: "vi", corrupted: { overall: { fullGate: rate(3, 4, 0.3, 0.95) } } } as unknown as LanguageMetrics;
    expect(measuredLanguages({ ...HarnessMetricsSchema.parse(metricsFixture), placeholder: false, languages: [l] })).toHaveLength(1);
  });
});

describe("operational split comes from Research's copy", () => {
  it("summarizes content/copy/operations.md without inventing text", () => {
    const md = fs.readFileSync(path.join(process.cwd(), "content/copy/operations.md"), "utf8");
    const s = operationsSummary(md);
    expect(s).toMatch(/Fast-Onset Hazards/);
    expect(s).toMatch(/Longer-Fuse Hazards/);
    expect(s).not.toMatch(/\*\*|`/);
  });
  it("returns null when the file is missing", () => expect(operationsSummary(null)).toBeNull());
});

describe("planned page", () => {
  it("lists remaining unbuilt or partial capabilities honestly", () => {
    expect(PLANNED.length).toBeGreaterThanOrEqual(8);
    expect(PLANNED.every((p) => p.name.trim().length > 0 && /planned/i.test(p.line))).toBe(true);
  });
});
