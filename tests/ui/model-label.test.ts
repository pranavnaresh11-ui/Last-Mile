import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ModelName } from "@/components/common/ModelName";
import { activeModelRows } from "@/features/overview/activeModels";
import { modelLabel } from "@/lib/client/modelLabel";

describe("modelLabel (contract v4 model ids)", () => {
  it("shows Groq models by name plus where they run", () => {
    expect(modelLabel("groq:openai/gpt-oss-120b")).toBe("gpt-oss-120b (on Groq)");
    expect(modelLabel("groq:llama-x")).toBe("llama-x (on Groq)");
  });
  it("shows Claude models by family and version, made by Anthropic", () => {
    expect(modelLabel("claude:claude-opus-5-5")).toBe("Claude Opus 5.5 (Anthropic)");
    expect(modelLabel("claude:claude-sonnet-5-5")).toBe("Claude Sonnet 5.5 (Anthropic)");
    expect(modelLabel("claude:claude-haiku-4-5")).toBe("Claude Haiku 4.5 (Anthropic)");
    expect(modelLabel("claude:claude-opus-5")).toBe("Claude Opus 5 (Anthropic)");
    expect(modelLabel("claude:some-future-id")).toBe("some-future-id (Anthropic)");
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
  it("labels the Claude checker and keeps its raw id for the tooltip", () => {
    expect(activeModelRows({ models: { generator: "gemini-3.5-flash-lite", verifier: "claude:claude-opus-5-5" } })![1]).toEqual({
      role: "Checks",
      label: "Claude Opus 5.5 (Anthropic)",
      raw: "claude:claude-opus-5-5",
    });
  });
  it("says 'not configured' for a null id and shows nothing when the server reports no models", () => {
    expect(activeModelRows({ models: { generator: null, verifier: null } })!.map((r) => r.label)).toEqual(["not configured", "not configured"]);
    expect(activeModelRows({})).toBeNull();
    expect(activeModelRows(undefined)).toBeNull();
  });
});

describe("ModelName (label with raw id tooltip)", () => {
  it("shows the Claude label and puts the raw id in the title", () => {
    const html = renderToStaticMarkup(createElement(ModelName, { id: "claude:claude-opus-5-5" }));
    expect(html).toBe('<span title="claude:claude-opus-5-5">Claude Opus 5.5 (Anthropic)</span>');
  });
});
