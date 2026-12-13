import { describe, expect, it } from "vitest";
import { activeModelRows } from "@/features/overview/activeModels";
import { modelLabel } from "@/lib/client/modelLabel";

describe("modelLabel (contract v4 model ids)", () => {
  it("shows Groq models by name plus where they run", () => {
    expect(modelLabel("groq:openai/gpt-oss-120b")).toBe("gpt-oss-120b (on Groq)");
    expect(modelLabel("groq:llama-x")).toBe("llama-x (on Groq)");
  });
  it("shows Gemini ids as they are, and keeps null as null", () => {
    expect(modelLabel("gemini-3.5-flash-lite")).toBe("gemini-3.5-flash-lite");
    expect(modelLabel("gemini-3.8-flash")).toBe("gemini-3.8-flash");
    expect(modelLabel(null)).toBeNull();
    expect(modelLabel(undefined)).toBeNull();
    expect(modelLabel("  ")).toBeNull();
  });
});

describe("activeModelRows (/api/health models)", () => {
  it("labels the writer and checker, keeping raw ids for the tooltip", () => {
    expect(activeModelRows({ models: { generator: "gemini-3.5-flash-lite", verifier: "groq:openai/gpt-oss-120b" } })).toEqual([
      { role: "Writes", label: "gemini-3.5-flash-lite", raw: "gemini-3.5-flash-lite" },
      { role: "Checks", label: "gpt-oss-120b (on Groq)", raw: "groq:openai/gpt-oss-120b" },
    ]);
  });
  it("says 'not configured' for a null id and shows nothing when the server reports no models", () => {
    expect(activeModelRows({ models: { generator: null, verifier: null } })!.map((r) => r.label)).toEqual(["not configured", "not configured"]);
    expect(activeModelRows({})).toBeNull();
    expect(activeModelRows(undefined)).toBeNull();
  });
});
