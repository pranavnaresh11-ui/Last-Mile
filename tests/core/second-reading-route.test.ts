import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const backTranslate = vi.fn();
let failNext = false;
vi.mock("@/core/llm", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/core/llm")>();
  return {
    ...actual,
    backTranslate: async (...args: unknown[]) => {
      if (failNext) throw new Error("network down");
      return backTranslate(...args);
    },
  };
});

const { POST } = await import("@/app/api/second-reading/route");
const { listLanguageInfos } = await import("@/core/languages");
const { SECOND_READING_NOTE } = await import("@/features/second-reading/shared");

const lang = listLanguageInfos()[0]!.code;

function req(body: unknown) {
  return new NextRequest("http://localhost:3000/api/second-reading", {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
    headers: { "content-type": "application/json" },
  });
}

describe("/api/second-reading (advisory, P1)", () => {
  const saved = { ...process.env };
  beforeEach(() => {
    backTranslate.mockReset();
    failNext = false;
  });
  afterEach(() => {
    process.env = { ...saved };
  });

  it("rejects bad input with 400", async () => {
    expect((await POST(req("not json"))).status).toBe(400);
    expect((await POST(req({ languageCode: lang }))).status).toBe(400);
    expect((await POST(req({ text: "", languageCode: lang }))).status).toBe(400);
    expect((await POST(req({ text: "x".repeat(1201), languageCode: lang }))).status).toBe(400);
    expect((await POST(req({ text: "hola", languageCode: "zz-nope" }))).status).toBe(400);
    expect(backTranslate).not.toHaveBeenCalled();
  });

  it("returns available:false (200) with no Groq key, without calling a model", async () => {
    delete process.env.GROQ_API_KEY;
    const res = await POST(req({ text: "hola", languageCode: lang }));
    expect(res.status).toBe(200);
    const j = await res.json();
    expect(j).toMatchObject({ available: false, advisory: true, model: "openai/gpt-oss-120b", note: SECOND_READING_NOTE });
    expect(j.reason).toMatch(/Groq/);
    expect(backTranslate).not.toHaveBeenCalled();
  });

  it("returns available:false (200) when the model call fails", async () => {
    process.env.GROQ_API_KEY = "test-key";
    process.env.MODEL_CHECKS = "on";
    failNext = true;
    const res = await POST(req({ text: "hola", languageCode: lang }));
    expect(res.status).toBe(200);
    expect((await res.json()).available).toBe(false);
  });

  it("returns the model id and back-translation when the call works", async () => {
    process.env.GROQ_API_KEY = "test-key";
    process.env.MODEL_CHECKS = "on";
    backTranslate.mockResolvedValue({
      value: { language_ok: true, back_translation: "Hello", facts: {}, uncertainties: [] },
      cached: false,
      model: "groq:openai/gpt-oss-120b",
    });
    const j = await (await POST(req({ text: "hola", languageCode: lang }))).json();
    expect(j).toMatchObject({ available: true, advisory: true, model: "openai/gpt-oss-120b", backTranslation: "Hello" });
  });
});
