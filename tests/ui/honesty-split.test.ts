import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import type { LanguageMetrics } from "@/contracts";
import { loadCases } from "@/features/honesty/loadMetrics";
import { falseAlarmSplit, LENGTH_EXPLANATION, splitSentence } from "@/features/honesty/metricsView";

// Svar's 02:20 decision: over-360 official translations stay counted as false alarms, and the page also
// shows the rate without them. These tests use made-up case rows only to exercise the arithmetic.
const lang = (n: number, k: number) => ({ clean: { n, falseAlarms: { fullGate: { k, n } } } }) as unknown as LanguageMetrics;
const row = (id: string, status: string, failed: string[], type = "clean") => ({ id, type, applied: true, status, failedCheckIds: failed });

describe("falseAlarmSplit", () => {
  const cases = [
    row("a", "failed", ["char_limit"]),
    row("b", "failed", ["char_limit", "numbers"]),
    row("c", "needs_human", ["source_has_instruction"]),
    row("d", "passed_automated", []),
    row("x", "failed", ["fact_negation"], "remove_negation"),
  ];
  it("separates length-only failures from every other reason, same n", () => {
    expect(falseAlarmSplit(lang(4, 3), cases)).toEqual({ n: 4, all: 3, lengthOnly: 1, otherThanLength: 2 });
  });
  it("returns null when the per-case file disagrees with the metrics file (never two conflicting numbers)", () => {
    expect(falseAlarmSplit(lang(4, 2), cases)).toBeNull();
    expect(falseAlarmSplit(lang(5, 3), cases)).toBeNull();
    expect(falseAlarmSplit(lang(4, 3), null)).toBeNull();
  });
  it("a needs_human with no failed check is not counted as a length failure", () => {
    expect(falseAlarmSplit(lang(1, 1), [row("e", "needs_human", [])])).toEqual({ n: 1, all: 1, lengthOnly: 0, otherThanLength: 1 });
  });
  it("sentence states both numbers and the explanation says it is a real finding", () => {
    expect(splitSentence({ n: 18, all: 10, lengthOnly: 7, otherThanLength: 3 })).toBe(
      "Of the 10 clean translations not passed, 7 failed only because the text is longer than the 360-character phone-alert limit. Not passed for any other reason: 3 of 18 (16.6%).",
    );
    expect(LENGTH_EXPLANATION).toMatch(/real finding/);
  });
});

describe("loadCases", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cases-"));
  it("missing or invalid → null; valid → rows", () => {
    expect(loadCases("vi", dir)).toBeNull();
    fs.writeFileSync(path.join(dir, "cases-vi.json"), "{");
    expect(loadCases("vi", dir)).toBeNull();
    fs.writeFileSync(path.join(dir, "cases-vi.json"), JSON.stringify([row("a", "failed", ["char_limit"])]));
    expect(loadCases("vi", dir)).toHaveLength(1);
  });
  it("rejects language codes that could escape the folder", () => {
    expect(loadCases("../vi", dir)).toBeNull();
  });
});
