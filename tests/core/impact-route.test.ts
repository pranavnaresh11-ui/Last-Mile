import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { UpstreamError } from "@/core/nws/client";

vi.mock("@/core/nws", () => ({
  getAlertDetail: vi.fn(async () => {
    throw new UpstreamError("NWS unreachable");
  }),
}));

const { POST: postImpact } = await import("@/app/api/impact/route");
const { POST: postUnits } = await import("@/app/api/impact/units/route");

function req(path: string, body: unknown) {
  return new NextRequest(`http://localhost:3000${path}`, {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  });
}

describe("impact routes when NWS is unreachable", () => {
  it("return 503 upstream_unavailable for a live alert", async () => {
    for (const [post, path] of [
      [postImpact, "/api/impact"],
      [postUnits, "/api/impact/units"],
    ] as const) {
      const res = await post(req(path, { alertId: "urn:oid:live-1", mode: "live" }));
      expect(res.status).toBe(503);
      expect((await res.json()).error.code).toBe("upstream_unavailable");
    }
  });

  it("still serve the demo alert, which never touches NWS", async () => {
    const res = await postImpact(req("/api/impact", { alertId: "demo-ida-nyc-2021", mode: "demo" }));
    expect(res.status).toBe(200);
  });
});
