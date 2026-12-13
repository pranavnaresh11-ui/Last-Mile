import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { AlertCurrencySchema, COPY, ExportResultSchema, type AlertCurrency } from "@/contracts";
import exportOk from "@/contracts/fixtures/export-ok.json";
import composePass from "@/contracts/fixtures/compose-pass.json";
import { checkCurrency, type CurrencyDeps, type LiveAlertSnapshot } from "@/core/currency";
import { currencyBanner, exportFilename, exportView } from "@/features/export/logic";
import { canExport, isPlaceholderGate, type StudioState } from "@/features/studio/logic";
import { GET as alertStatusGET } from "@/app/api/alert-status/[id]/route";
import { POST as exportPOST } from "@/app/api/export/route";

const fixture = ExportResultSchema.parse(exportOk);
const realBody = `${COPY.exportHeader}\n\nএখনই উঁচু স্থানে যান।`;
const real = {
  ...fixture,
  body: realBody,
  record: fixture.record ? { ...fixture.record, textHash: "ab".repeat(32), text: "এখনই উঁচু স্থানে যান।" } : null,
};

describe("export view", () => {
  it("never offers sample data (all-zero hash or no record) for copying", () => {
    expect(exportView(fixture).kind).toBe("blocked");
    expect(exportView({ ...real, record: null }).kind).toBe("blocked");
  });
  it("shows a real body exactly, header first", () => {
    const v = exportView(real);
    expect(v).toEqual({ kind: "ready", body: realBody });
  });
  it("refuses a body without the unofficial-draft header", () => {
    expect(exportView({ ...real, body: "no header" }).kind).toBe("blocked");
  });
  it("shows the server's reason when blocked", () => {
    expect(exportView({ ...real, ok: false, blockedReason: "Rejected by reviewer." })).toEqual({ kind: "blocked", reason: "Rejected by reviewer." });
    const cancelled = { ...real, ok: false, blockedReason: null, currency: { ...real.currency, status: "simulated_cancelled" as const, reason: COPY.simulatedLabel } };
    expect(exportView(cancelled)).toEqual({ kind: "blocked", reason: COPY.simulatedLabel });
  });
  it("builds the spec filename", () => {
    expect(exportFilename("demo-ida-nyc-2021", "bn", "wea360", "txt")).toBe("lastmile-demo-ida-nyc-2021-bn-wea360.txt");
    expect(exportFilename("urn:oid:2.49/x", "vi", "wea90", "json")).toBe("lastmile-urn_oid_2.49_x-vi-wea90-verification.json");
  });
});

/** Real UpdateLock logic (Lane A's checkCurrency) with the NWS lookups mocked, then Lane B's banner. */
const NOW = new Date("2026-12-13T08:00:00Z");
function deps(alert: LiveAlertSnapshot | null | "down", active: { id: string; references: string[] }[] | "down" = []): CurrencyDeps {
  return {
    getAlert: async () => {
      if (alert === "down") throw new Error("unreachable");
      return alert;
    },
    getActiveReferences: async () => {
      if (active === "down") throw new Error("unreachable");
      return active;
    },
    now: () => NOW,
  };
}
const live = (o: Partial<LiveAlertSnapshot> = {}): LiveAlertSnapshot => ({
  id: "urn:x",
  messageType: "Alert",
  replacedBy: null,
  expires: "2026-12-13T12:00:00Z",
  ...o,
});
async function bannerFor(c: Promise<AlertCurrency>) {
  const cur = AlertCurrencySchema.parse(await c);
  return { cur, b: currencyBanner(cur) };
}

describe("UpdateLock banner for every status (real currency logic, NWS mocked)", () => {
  it("current: exportable", async () => {
    const { cur, b } = await bannerFor(checkCurrency("urn:x", "none", deps(live())));
    expect(cur.status).toBe("current");
    expect(b).toMatchObject({ tone: "pass", exportable: true });
  });
  it("updated (replacedBy or a newer active alert): blocked, names the newer message", async () => {
    const r1 = await bannerFor(checkCurrency("urn:x", "none", deps(live({ replacedBy: "urn:y" }))));
    expect(r1.cur.status).toBe("updated");
    expect(r1.b.exportable).toBe(false);
    expect(r1.b.reason).toContain("urn:y");
    const r2 = await bannerFor(checkCurrency("urn:x", "none", deps(live(), [{ id: "urn:z", references: ["urn:x"] }])));
    expect(r2.cur.status).toBe("updated");
    expect(r2.b.reason).toContain("urn:z");
  });
  it("cancelled: blocked, severity", async () => {
    const { cur, b } = await bannerFor(checkCurrency("urn:x", "none", deps(live({ messageType: "Cancel" }))));
    expect(cur.status).toBe("cancelled");
    expect(b).toMatchObject({ tone: "severity", exportable: false });
  });
  it("expired: blocked", async () => {
    const { cur, b } = await bannerFor(checkCurrency("urn:x", "none", deps(live({ expires: "2026-12-13T07:00:00Z" }))));
    expect(cur.status).toBe("expired");
    expect(b.exportable).toBe(false);
  });
  it("unknown when NWS is down: blocked, warning", async () => {
    const r1 = await bannerFor(checkCurrency("urn:x", "none", deps("down")));
    expect(r1.cur.status).toBe("unknown");
    expect(r1.b).toMatchObject({ tone: "warning", exportable: false });
    const r2 = await bannerFor(checkCurrency("urn:x", "none", deps(live(), "down")));
    expect(r2.cur.status).toBe("unknown");
  });
  it("demo replay is exportable; simulated cancel/update are labelled SIMULATED and blocked; live ids never simulate", async () => {
    const d = await bannerFor(checkCurrency("demo-ida-nyc-2021", "none", deps(null)));
    expect(d.cur.status).toBe("demo");
    expect(d.b.exportable).toBe(true);
    const sc = await bannerFor(checkCurrency("demo-ida-nyc-2021", "cancelled", deps(null)));
    expect(sc.cur.status).toBe("simulated_cancelled");
    expect(sc.b).toMatchObject({ tone: "simulation", exportable: false, reason: COPY.simulatedLabel });
    const su = await bannerFor(checkCurrency("demo-ida-nyc-2021", "updated", deps(null)));
    expect(su.b.exportable).toBe(false);
    const ls = await bannerFor(checkCurrency("urn:x", "cancelled", deps(live())));
    expect(ls.cur.status).toBe("current");
  });
});

describe("real routes, in-process, no network and no key", () => {
  it("/api/alert-status for the demo alert honours simulate=cancelled", async () => {
    const res = await alertStatusGET(new NextRequest("http://localhost/api/alert-status/demo-ida-nyc-2021?simulate=cancelled"), {
      params: Promise.resolve({ id: "demo-ida-nyc-2021" }),
    });
    const cur = AlertCurrencySchema.parse(await res.json());
    expect(cur.status).toBe("simulated_cancelled");
    expect(currencyBanner(cur).exportable).toBe(false);
  });
  it("/api/export refuses a made-up token with the server's reason, and the panel shows nothing to copy", async () => {
    const res = await exportPOST(
      new NextRequest("http://localhost/api/export", {
        method: "POST",
        body: JSON.stringify({
          candidateText: "এখনই উঁচু স্থানে যান।",
          token: "not-a-real.token",
          channel: "wea360",
          reviewer: { decision: "approved", note: "" },
          demoSimulation: "none",
        }),
      }),
    );
    expect(res.status).toBe(200);
    const r = ExportResultSchema.parse(await res.json());
    expect(r.ok).toBe(false);
    expect(r.body).toBe("");
    expect(r.blockedReason).toMatch(/changed after it was checked|check expired/);
    expect(exportView(r)).toEqual({ kind: "blocked", reason: r.blockedReason });
  });
  it("/api/export rejects malformed input with 400", async () => {
    const res = await exportPOST(new NextRequest("http://localhost/api/export", { method: "POST", body: "{" }));
    expect(res.status).toBe(400);
  });
});

describe("fixture gates never look like real passes", () => {
  const g = composePass.final as unknown as NonNullable<StudioState["gate"]>;
  it("flags stub model ids even with a non-zero hash", () => {
    const disguised = { ...g, textHash: "9f".repeat(32), candidateText: "এখনই উঁচু স্থানে যান।" };
    expect(isPlaceholderGate(disguised)).toBe(true);
    const state: StudioState = { text: disguised.candidateText, gate: { ...disguised, token: "t" }, checkedText: disguised.candidateText, compose: null };
    expect(canExport(state)).toBe(false);
  });
  it("accepts real model ids", () => {
    const realGate = { ...g, textHash: "9f".repeat(32), candidateText: "x", modelIds: { generator: "gemini-3-pro", verifier: "gemini-3-flash", extractor: "gemini-3-flash" } };
    expect(isPlaceholderGate(realGate)).toBe(false);
  });
});
