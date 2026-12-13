import { describe, expect, it } from "vitest";
import type { GateResult } from "@/contracts";
import { compareBackTranslations, isThirdFamily, modelFamily, readSecondBackTranslation } from "@/features/backtranslator/logic";

const gateWith = (detail?: Record<string, unknown>) =>
  ({ checks: [{ id: "back_translation", layer: "model", status: "pass", label: "Back-translation", reason: "ok", ...(detail ? { detail } : {}) }] }) as Pick<GateResult, "checks">;

describe("second back-translation reader", () => {
  it("is null when the server provides none (today: not configured)", () => {
    expect(readSecondBackTranslation(gateWith())).toBeNull();
    expect(readSecondBackTranslation(null)).toBeNull();
    expect(readSecondBackTranslation(gateWith({ secondBackTranslation: { model: "", text: "x" } }))).toBeNull();
  });
  it("reads detail.secondBackTranslation on the back_translation row", () => {
    const g = gateWith({ secondBackTranslation: { model: "groq:openai/gpt-oss-120b", text: "Do not travel." } });
    expect(readSecondBackTranslation(g)).toEqual({ model: "groq:openai/gpt-oss-120b", text: "Do not travel." });
  });
});

describe("model families", () => {
  it("names the families of the app's model ids", () => {
    expect(modelFamily("gemini-3.8-flash")).toBe("Google Gemini");
    expect(modelFamily("claude:claude-opus-5-5")).toBe("Anthropic Claude");
    expect(modelFamily("groq:openai/gpt-oss-120b")).toBe("OpenAI (gpt-oss)");
    expect(modelFamily(null)).toBe("unknown");
  });
  it("accepts only a third family as independent", () => {
    expect(isThirdFamily("groq:openai/gpt-oss-120b", "gemini-3.5-flash-lite", "claude:claude-opus-5-5")).toBe(true);
    expect(isThirdFamily("gemini-3.8-flash", "gemini-3.5-flash-lite", "claude:claude-opus-5-5")).toBe(false);
    expect(isThirdFamily("mystery-model", "gemini-3.5-flash-lite", null)).toBe(false);
  });
});

describe("compareBackTranslations", () => {
  const A = "Flash flood emergency until 11:30 PM. Move to higher ground now. Do not attempt to travel.";
  it("agrees when negations, times and numbers match even with different wording", () => {
    const r = compareBackTranslations(A, "Flash flood emergency in effect until 11:30 PM. Go to high ground now. Do not try to travel.");
    expect(r.rows.find((x) => x.id === "times")!.status).toBe("agree");
    expect(r.rows.find((x) => x.id === "negations")!.status).toBe("differ"); // "attempt" vs "try": a person looks
  });
  it("flags a lost negation", () => {
    const r = compareBackTranslations(A, "Flash flood emergency until 11:30 PM. Move to higher ground now. Attempt to travel.");
    expect(r.overall).toBe("differ");
    expect(r.rows.find((x) => x.id === "negations")!.onlyFirst).toEqual(["do not attempt"]);
  });
  it("flags a changed time and a changed number", () => {
    const r = compareBackTranslations("Until 11:30 PM. Up to 5 inches.", "Until 11:30 AM. Up to 8 inches.");
    expect(r.rows.find((x) => x.id === "times")!.status).toBe("differ");
    expect(r.rows.find((x) => x.id === "numbers")!.status).toBe("differ");
  });
  it("agrees with itself, and word overlap never decides", () => {
    const r = compareBackTranslations(A, A);
    expect(r.overall).toBe("agree");
    expect(r.wordOverlap).toBe(1);
  });
});
