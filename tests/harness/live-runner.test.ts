import { describe, expect, it } from "vitest";
import { loadFccTemplates } from "@/core/fcc";
import { fallbackFacts, fccCleanItems } from "@/core/harness/cases";
import { composeCleanItems, liveRunner } from "@/core/harness/runner";
import type { LlmClient } from "@/core/llm/client";
import { getGlossary, getLanguageConfig, getMustPreserve } from "@/core/languages";

// No network and no key: a client whose every model call fails. Lane A's gate must then skip the model
// rows (needs_human), never pass, and the composer must record the draft as dropped.
const failingLlm: LlmClient = {
  generatorModel: "test-generator",
  verifierModel: "test-verifier",
  callJson: async () => {
    throw new Error("offline");
  },
  callJsonDetailed: async () => {
    throw new Error("offline");
  },
} as unknown as LlmClient;

const templates = loadFccTemplates();
const vi = { language: getLanguageConfig("vi"), glossary: getGlossary("vi"), mustPreserve: getMustPreserve() };
const bn = { language: getLanguageConfig("bn"), glossary: getGlossary("bn"), mustPreserve: getMustPreserve() };
const item = fccCleanItems(templates, "vi").find((i) => i.alertTypeKey === "flash_flood_warning")!;

describe("liveRunner (B-009 part 2 wiring to Lane A's runGate)", () => {
  it("runs the full gate with model checks requested; failed model calls give needs_human, never a pass", async () => {
    const runner = liveRunner(vi, failingLlm);
    expect(runner.mode).toBe("live");
    expect(runner.modelIds).toEqual({ generator: "test-generator", verifier: "test-verifier" });
    const r = await runner.run({ candidateText: item.cleanText, languageCode: "vi", sourceText: item.sourceText, alertTypeKey: item.alertTypeKey, facts: fallbackFacts(item) });
    expect(r.status).not.toBe("passed_automated");
    expect(r.status).toBe("needs_human");
  });
  it("waits paceMs between runs (not before the first)", async () => {
    const waits: number[] = [];
    const runner = liveRunner(vi, failingLlm, { paceMs: 1234, sleep: async (ms) => void waits.push(ms) });
    const input = { candidateText: item.cleanText, languageCode: "vi", sourceText: item.sourceText, alertTypeKey: item.alertTypeKey, facts: null };
    await runner.run(input);
    await runner.run(input);
    await runner.run(input);
    expect(waits).toEqual([1234, 1234]);
  });
});

describe("composeCleanItems (spec 15.3 demo-language clean set)", () => {
  it("keeps only drafts that passed and records every dropped source with a reason", async () => {
    const sources = [
      { id: "flash_flood_warning", alertTypeKey: "flash_flood_warning", sourceText: item.sourceText, facts: null },
      { id: "tornado_warning", alertTypeKey: "tornado_warning", sourceText: "Tornado Warning in this area until 11:45 PM EDT. Take shelter now.", facts: null },
    ];
    const out = await composeCleanItems(sources, "bn", bn, failingLlm, { sleep: async () => {} });
    expect(out.items).toEqual([]);
    expect(out.dropped.map((d) => d.id)).toEqual(["flash_flood_warning", "tornado_warning"]);
    for (const d of out.dropped) {
      expect(d.status).not.toBe("passed_automated");
      expect(d.reason.length).toBeGreaterThan(0);
    }
  });
});
