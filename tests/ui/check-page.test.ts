import { describe, expect, it } from "vitest";
import type { GateResult } from "@/contracts";
import { getGlossary, getLanguageConfig } from "@/core/languages";
import { BREAKERS, breakIt, modelChecksSkipped } from "@/features/check/logic";

// Real research content (content/languages/bn.json) and the Bengali sentence from the compose fixture, without "STUB:".
const bn = getLanguageConfig("bn")!;
const bnGloss = getGlossary("bn");
const TEXT = "Queens County-এ 11:45 PM EDT পর্যন্ত আকস্মিক বন্যা সতর্কতা। এখনই উঁচু স্থানে যান। প্লাবিত রাস্তায় গাড়ি চালাবেন না।";

describe("break-it buttons use the sourced word lists", () => {
  it("removes the Bengali 'do not' as a whole word", () => {
    const r = breakIt(TEXT, "remove_negation", bn, bnGloss, null, 1);
    expect(r.applied).toBe(true);
    expect(r.text).not.toMatch(/চালাবেন না।/);
    expect(r.text).toContain("চালাবেন");
  });
  it("changes the time deterministically", () => {
    const a = breakIt(TEXT, "change_time", bn, bnGloss, null, 3);
    const b = breakIt(TEXT, "change_time", bn, bnGloss, null, 3);
    expect(a.applied).toBe(true);
    expect(a.text).toBe(b.text);
    expect(a.text).not.toContain("11:45");
  });
  it("says 'not applicable' instead of guessing places without source facts", () => {
    const r = breakIt(TEXT, "change_location", bn, bnGloss, null, 1);
    expect(r.applied).toBe(false);
    expect(r.text).toBe(TEXT);
  });
  it("swaps a place once the server's source facts are known", () => {
    const facts = { hazard: "flash flood", locations: ["Queens County"], actions: [], directions: [], times: [], numbers: [] };
    const r = breakIt(TEXT, "change_location", bn, bnGloss, facts, 1);
    expect(r.applied).toBe(true);
    expect(r.text).not.toContain("Queens County");
  });
  it("offers the two spec examples first", () => {
    expect(BREAKERS.slice(0, 2).map((b) => b.type)).toEqual(["remove_negation", "reverse_direction"]);
  });
});

describe("model checks unavailable", () => {
  const c = (layer: "rule" | "model", status: "pass" | "skip") => ({ id: "back_translation" as const, layer, status, label: "x", reason: "y" });
  it("only when every model check skipped", () => {
    expect(modelChecksSkipped({ checks: [c("rule", "pass"), c("model", "skip")] } as unknown as GateResult)).toBe(true);
    expect(modelChecksSkipped({ checks: [c("model", "skip"), c("model", "pass")] } as unknown as GateResult)).toBe(false);
    expect(modelChecksSkipped({ checks: [c("rule", "pass")] } as unknown as GateResult)).toBe(false);
  });
});

describe("break-it on the real prefilled demo text (Bengali, Phone alert 360)", () => {
  const DEMO =
    "জরুরি! New York City Metro এলাকায় আকস্মিক বন্যা। অবিলম্বে উঁচু স্থানে যান! 1130 PM EDT পর্যন্ত। প্লাবিত রাস্তায় গাড়ি চালাবেন না, ঘুরে দাঁড়ান।";
  const facts = { hazard: "flash flood emergency", locations: ["New York City Metro"], actions: [], directions: [], times: [], numbers: ["1130"] };
  it("changes a time written without a colon", () => {
    const r = breakIt(DEMO, "change_time", bn, bnGloss, facts, 1);
    expect(r.applied).toBe(true);
    expect(r.text).toContain("1230 PM EDT");
    expect(r.text).not.toContain("1130");
  });
  it("swaps the place that is in the text for another place from the alert area", () => {
    const r = breakIt(DEMO, "change_location", bn, bnGloss, facts, 1);
    expect(r.applied).toBe(true);
    expect(r.text).not.toContain("New York City Metro");
    expect(r.text).toContain("Kings");
  });
});
