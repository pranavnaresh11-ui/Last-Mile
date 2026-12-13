import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

const h = vi.hoisted(() => ({
  enabled: true,
  client: null as null | { verifierModel: string; callJsonDetailed: ReturnType<typeof vi.fn> },
}));

vi.mock("@/core/llm", async (orig) => {
  const actual = await orig<typeof import("@/core/llm")>();
  return {
    ...actual,
    modelChecksEnabled: () => h.enabled,
    createLlmClientFromEnv: () => h.client,
  };
});

const { POST } = await import("@/app/api/source-guard-check/route");

function req(body: unknown): NextRequest {
  return new Request("http://localhost/api/source-guard-check", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  }) as unknown as NextRequest;
}

beforeEach(() => {
  h.enabled = true;
  h.client = { verifierModel: "groq:openai/gpt-oss-120b", callJsonDetailed: vi.fn() };
});

describe("POST /api/source-guard-check", () => {
  it("rejects missing, empty and too-long text with 400", async () => {
    expect((await POST(req({}))).status).toBe(400);
    expect((await POST(req({ sourceText: "   " }))).status).toBe(400);
    expect((await POST(req({ sourceText: "x".repeat(2001) }))).status).toBe(400);
    expect((await POST(req("not json"))).status).toBe(400);
    expect(h.client!.callJsonDetailed).not.toHaveBeenCalled();
  });

  it("returns available:false with HTTP 200 when model checks are off or no key", async () => {
    h.enabled = false;
    let res = await POST(req({ sourceText: "Flash flood warning." }));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ available: false, advisory: true });
    h.enabled = true;
    h.client = null;
    res = await POST(req({ sourceText: "Flash flood warning." }));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ available: false, advisory: true });
  });

  it("returns available:false when the model call fails", async () => {
    h.client!.callJsonDetailed.mockRejectedValue(new Error("boom"));
    const res = await POST(req({ sourceText: "Flash flood warning." }));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ available: false, advisory: true });
  });

  it("returns parsed findings and the answering model id", async () => {
    h.client!.callJsonDetailed.mockResolvedValue({
      value: { findings: [{ issue: "No protective action is given.", severity: "warning" }] },
      cached: false,
      model: "claude:claude-sonnet-5-5",
    });
    const res = await POST(req({ sourceText: "Flash flood warning for Harris County until 5 PM." }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({
      available: true,
      advisory: true,
      model: "claude-sonnet-5-5",
      findings: [{ issue: "No protective action is given.", severity: "warning" }],
    });
    expect(body.note).toMatch(/Not part of the verdict/);
    const args = h.client!.callJsonDetailed.mock.calls[0]?.[0] as { model: string; user: string };
    expect(args.model).toBe("groq:openai/gpt-oss-120b");
    expect(args.user).toContain("Harris County");
  });
});
