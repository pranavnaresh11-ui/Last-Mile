import { expect, test } from "@playwright/test";

// UpdateLock and export against the REAL A-011 routes. These need no model key: a pass token cannot exist
// without one, so these cases check what the server refuses and what UpdateLock reports. The export flows
// that need a real pass live in gate.spec.ts and skip without GEMINI_API_KEY.

const DEMO = "demo-ida-nyc-2021";

test.describe("UpdateLock (real /api/alert-status)", () => {
  test("demo replay reports demo; simulated cancel and update are labelled SIMULATED", async ({ request }) => {
    const base = await (await request.get(`/api/alert-status/${DEMO}`)).json();
    expect(base.status).toBe("demo");
    const cancelled = await (await request.get(`/api/alert-status/${DEMO}?simulate=cancelled`)).json();
    expect(cancelled.status).toBe("simulated_cancelled");
    expect(cancelled.reason).toMatch(/SIMULATED/i);
    const updated = await (await request.get(`/api/alert-status/${DEMO}?simulate=updated`)).json();
    expect(updated.status).toBe("simulated_updated");
  });

  test("a live id never honours simulate", async ({ request }) => {
    const res = await request.get(`/api/alert-status/${encodeURIComponent("urn:oid:not-a-real-alert")}?simulate=cancelled`);
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.status).not.toMatch(/^simulated_/);
  });
});

test.describe("export refusals (real /api/export)", () => {
  test("a made-up token is refused with the server's reason and an empty body", async ({ request }) => {
    const res = await request.post("/api/export", {
      data: { candidateText: "এখনই উঁচু স্থানে যান।", token: "not-a-real.token", channel: "wea360", reviewer: { decision: "approved", note: "" }, demoSimulation: "none" },
    });
    expect(res.status()).toBe(200);
    const r = await res.json();
    expect(r.ok).toBe(false);
    expect(r.body).toBe("");
    expect(r.record).toBeNull();
    expect(r.blockedReason).toMatch(/changed after it was checked|check expired/);
  });

  test("malformed input is a 400", async ({ request }) => {
    const res = await request.post("/api/export", { data: { candidateText: "" } });
    expect(res.status()).toBe(400);
  });
});
