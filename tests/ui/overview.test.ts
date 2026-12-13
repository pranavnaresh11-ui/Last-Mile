import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import metricsFixture from "@/contracts/fixtures/metrics.json";
import { HarnessMetricsSchema, type AlertSummary, type ComposeResult, type FeatureCollection, type GapSummary, type ImpactResult, type LanguageMetrics } from "@/contracts";
import { measuredLanguages, pct, rateSentence } from "@/features/honesty/metricsView";
import { communicationGaps, feedCounts, liveAlerts, realGapSummary, topWarnings } from "@/features/overview/data";
import { buildStory, groupByLanguage, joinFormats, pipelineCounts, plainReason, summarizeCompose, verdictOf } from "@/features/overview/messages";
import { operationsSummary } from "@/features/overview/operations";
import { splitUnits } from "@/features/overview/OverviewMap";
import { PLANNED } from "@/features/overview/planned";
import { etClock, etDateTime, minutesAgoLabel } from "@/features/overview/time";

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
  it("lists only genuinely unbuilt capabilities honestly", () => {
    expect(PLANNED.length).toBeGreaterThanOrEqual(4);
    expect(PLANNED.every((p) => p.name.trim().length > 0 && /planned/i.test(p.line))).toBe(true);
  });
});

function fakeCompose(overrides: {
  lang: string;
  format: ComposeResult["final"]["format"];
  status: ComposeResult["status"];
  token: string | null;
  checks?: ComposeResult["final"]["checks"];
}): ComposeResult {
  return {
    status: overrides.status,
    attempts: [],
    note: null,
    final: {
      languageCode: overrides.lang,
      format: overrides.format,
      text: "sample",
      charCount: 6,
      maxChars: 360,
      status: overrides.status,
      token: overrides.token,
      checks: overrides.checks ?? [],
      checkedAt: "2026-12-13T14:40:00.000Z",
      modelIds: { generator: "gemini-3.5-flash-lite", verifier: "claude:claude-sonnet-5-5" },
      precomputed: true,
    } as unknown as ComposeResult["final"],
  } as unknown as ComposeResult;
}

describe("overview message verdicts and dynamic story", () => {
  it("requires a signed token for verdict=ready (unsigned never shown as ready)", () => {
    expect(verdictOf("passed_automated", "sig-token")).toBe("ready");
    expect(verdictOf("passed_automated", null)).toBe("unsigned");
    expect(verdictOf("needs_human", null)).toBe("needs_human");
    expect(verdictOf("failed", null)).toBe("blocked");
  });

  it("derives the two-sided story from actual verdicts without hard-coding a language", () => {
    const viPass = summarizeCompose(
      fakeCompose({
        lang: "vi",
        format: "wea360",
        status: "passed_automated",
        token: "signed",
        checks: [{ id: "char_limit", label: "Character limit", layer: "rule", status: "pass", reason: "ok" } as ComposeResult["final"]["checks"][number]],
      }),
      { name: "Vietnamese", nativeName: "Tiếng Việt" },
    );
    const bnBlock = summarizeCompose(
      fakeCompose({
        lang: "bn",
        format: "wea360",
        status: "failed",
        token: null,
        checks: [
          {
            id: "fact_protective_action",
            label: "Protective action kept",
            layer: "model",
            status: "fail",
            reason: "The CHECK facts dropped do_not_travel_or_drive.",
          } as ComposeResult["final"]["checks"][number],
        ],
      }),
      { name: "Bengali", nativeName: "বাংলা" },
    );

    const story = buildStory([bnBlock, viPass]);
    expect(story.pass?.language.code).toBe("vi");
    expect(story.blocked?.language.code).toBe("bn");
    expect(story.blocked?.reason?.id).toBe("fact_protective_action");
    expect(story.blocked?.reason?.reason).toContain("The back-translation");
    expect(story.blocked?.reason?.reason).toContain("'do not travel or drive'");

    const counts = pipelineCounts([bnBlock, viPass]);
    expect(counts).toEqual({ total: 2, ready: 1, needsHuman: 0, blocked: 1 });
    expect(groupByLanguage([bnBlock, viPass]).map((g) => g.code)).toEqual(["bn", "vi"]);
    expect(joinFormats([viPass])).toBe("360 characters");
  });

  it("rewrites internal keys and CHECK shorthand cleanly", () => {
    expect(plainReason("CHECK missed higher_lower")).toBe("the back-translation missed 'higher ground'");
  });
});

describe("overview data selectors and map split", () => {
  it("excludes demo alert from live alert counts and ranks phone-alert severities first", () => {
    const alerts = [
      { id: "demo-ida-nyc-2021", event: "Flash Flood Warning", alertTypeKey: "flash_flood_warning", severity: "Extreme", sent: "2021-09-02T01:28:00Z" },
      { id: "nws-minor", event: "Frost Advisory", alertTypeKey: null, severity: "Minor", sent: "2026-12-13T14:00:00Z" },
      { id: "nws-ffw", event: "Flash Flood Warning", alertTypeKey: "flash_flood_warning", severity: "Severe", sent: "2026-12-13T13:00:00Z" },
    ] as unknown as AlertSummary[];
    expect(liveAlerts(alerts).map((a) => a.id)).toEqual(["nws-minor", "nws-ffw"]);
    expect(topWarnings(alerts, 2)[0]?.id).toBe("nws-ffw");
    expect(feedCounts(alerts)).toEqual({ total: 2, phoneAlertTypes: 1, severeOrWorse: 1 });
  });

  it("hides stub gap summaries and keeps real ones", () => {
    expect(realGapSummary({ note: "STUB pending" } as unknown as GapSummary)).toBeNull();
    expect(realGapSummary({ note: null, alertsWithImpact: 3 } as unknown as GapSummary)?.alertsWithImpact).toBe(3);
  });

  it("computes communication gaps for uncovered languages and pins replay codes", () => {
    const impact = {
      languages: [
        { code: "es", name: "Spanish", coveredByCurrentPhoneAlerts: true, fccTemplateLanguage: true, supportedByLastMile: true, isGroup: false, estimate: { estimate: 50000, low: 45000, high: 55000 } },
        { code: "zh", name: "Chinese", coveredByCurrentPhoneAlerts: false, fccTemplateLanguage: true, supportedByLastMile: false, isGroup: false, estimate: { estimate: 40000, low: 36000, high: 44000 } },
        { code: "bn", name: "Bengali", coveredByCurrentPhoneAlerts: false, fccTemplateLanguage: false, supportedByLastMile: true, isGroup: false, estimate: { estimate: 12000, low: 10000, high: 14000 } },
      ],
    } as unknown as ImpactResult;
    const gaps = communicationGaps(impact, ["bn"], 1);
    expect(gaps.notCarried).toBe(2);
    expect(gaps.noTemplate).toBe(1);
    expect(gaps.rows.map((r) => r.code)).toEqual(["zh", "bn"]);
  });

  it("splits 11-digit tracts from 5-digit counties for hatched styling", () => {
    const fc = {
      type: "FeatureCollection",
      features: [
        { type: "Feature", properties: { geoid: "36081000100" }, geometry: null },
        { type: "Feature", properties: { geoid: "34003" }, geometry: null },
      ],
    } as unknown as FeatureCollection;
    const split = splitUnits(fc);
    expect(split.tracts?.features).toHaveLength(1);
    expect(split.counties?.features).toHaveLength(1);
  });

  it("formats ET timestamps and relative sample times", () => {
    expect(etClock("2026-12-13T15:00:00.000Z")).toMatch(/10:00 AM ET/);
    expect(etDateTime("2021-09-02T01:28:00.000Z", new Date("2026-12-13T15:00:00.000Z"))).toMatch(/2021.*ET$/);
    expect(minutesAgoLabel(0)).toBe("just now");
    expect(minutesAgoLabel(12)).toBe("12 min ago");
    expect(minutesAgoLabel(120)).toBe("2 h ago");
  });
});
