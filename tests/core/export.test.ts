// A-011 export (BUILD_SPEC 13.3): every refusal reason in order, the simulated block, and a valid demo export.
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import {
  CONTRACT_VERSION,
  COPY,
  ExportResultSchema,
  type AlertCurrency,
  type DataMode,
  type ExportRequest,
  type GateResult,
} from "@/contracts";
import { CURRENCY_REASONS, EXPORT_REASONS, checkCurrency, runExport, type ExportDeps } from "@/core/currency";
import { hashText } from "@/core/gate";
import { issueToken, verifyToken } from "@/core/security/token";
import { contentFor, resolveSource } from "@/app/api/_shared/gate-service";
import { POST as postExport } from "@/app/api/export/route";

const KEY = Buffer.from("export-test-secret-32-bytes-long!!", "utf8");
const NOW = new Date("2026-12-13T07:00:00Z");
const DEMO = "demo-ida-nyc-2021";
const DEMO_VERSION = "2021-09-02T01:28:00Z";
const LIVE = "urn:oid:2.49.0.1.840.0.aaaa.001.1";

// Vietnamese draft that passes every rule check against the demo source with the vi content in content/.
const GOOD =
  "KHẨN CẤP LŨ QUÉT tại New York City Metro đến 11:30 tối EDT. Ngập lụt rất nguy hiểm. Hãy lên vùng đất cao ngay! Không đi lại trừ khi đang rời khỏi vùng ngập lụt hoặc có lệnh di tản. Quay lại, đừng chết đuối.";
// Flips the direction (cao -> thấp) and drops a negation: the rule checks must fail it.
const BAD = "KHẨN CẤP LŨ QUÉT tại New York City Metro đến 11:30 tối EDT. Hãy xuống vùng đất thấp ngay!";
const BACK = "FLASH FLOOD EMERGENCY in New York City Metro until 11:30 PM EDT. Move to higher ground now!";

function gate(text: string, over: Partial<GateResult> = {}): Omit<GateResult, "token" | "cached" | "precomputed"> {
  return {
    contractVersion: CONTRACT_VERSION,
    status: "passed_automated",
    rulesOnlyStatus: "passed_automated",
    checks: [
      { id: "char_limit", layer: "rule", status: "pass", label: "Fits", reason: "Fits." },
      { id: "fact_negation", layer: "model", status: "pass", label: "Negation", reason: "Kept." },
      { id: "encoding", layer: "rule", status: "warn", label: "Encoding", reason: "UCS-2." },
      { id: "glossary", layer: "rule", status: "skip", label: "Glossary", reason: "Not sourced." },
    ],
    candidateText: text,
    textHash: hashText(text),
    languageCode: "vi",
    format: "wea360",
    alertId: DEMO,
    alertVersion: DEMO_VERSION,
    sourceFacts: null,
    backTranslation: BACK,
    backFacts: null,
    charCount: { graphemes: 1, codeUnits: 1, words: 1, encoding: "UCS2", smsSegments: null, limit: 360, unit: "characters", measured: 1, overBy: 0 },
    modelIds: { generator: "gen-model", verifier: "ver-model", extractor: "ver-model" },
    checkedAt: "2026-12-13T06:55:00.000Z",
    ...over,
  };
}

const token = (text: string, mode: DataMode = "demo", over: Partial<GateResult> = {}, nowMs = NOW.getTime()) =>
  issueToken(gate(text, over), mode, KEY, nowMs) as string;

const request = (over: Partial<ExportRequest> = {}): ExportRequest => ({
  candidateText: GOOD,
  token: token(GOOD),
  channel: "wea360",
  reviewer: { decision: "approved", note: "Read by a Vietnamese speaker." },
  demoSimulation: "none",
  ...over,
});

/** Real token verification, source, content and demo UpdateLock; live currency is scripted. */
function deps(liveCurrency: AlertCurrency["status"] = "current", calls: string[] = []): ExportDeps {
  return {
    verifyToken: (t, text) => verifyToken(t, text, KEY, NOW.getTime()),
    loadSource: async (alertId, mode) => {
      calls.push(`source:${alertId}`);
      if (alertId === LIVE) {
        const demo = await resolveSource({ alertId: DEMO, mode: "demo" });
        return demo ? { text: demo.composeSource, alertTypeKey: demo.alertTypeKey } : null;
      }
      const s = await resolveSource({ alertId, mode });
      return s ? { text: s.composeSource, alertTypeKey: s.alertTypeKey } : null;
    },
    content: (code) => contentFor(code)?.content ?? null,
    checkCurrency: (alertId, simulate) => {
      calls.push(`currency:${alertId}`);
      return checkCurrency(alertId, simulate, {
        getAlert: async (id) => ({ id, messageType: liveCurrency === "cancelled" ? "Cancel" : "Alert", replacedBy: liveCurrency === "updated" ? "https://api.weather.gov/alerts/urn:new" : null, expires: liveCurrency === "expired" ? "2026-12-13T06:00:00Z" : "2026-12-13T09:00:00Z" }),
        getActiveReferences: async () => {
          if (liveCurrency === "unknown") throw new Error("down");
          return [];
        },
        now: () => NOW,
      });
    },
    now: () => NOW,
  };
}

const run = async (req: ExportRequest, d = deps()) => ExportResultSchema.parse(await runExport(req, d));

describe("export refusals, in 13.3 order", () => {
  it("step 2: a malformed token is refused", async () => {
    const r = await run(request({ token: "STUB-TOKEN" }));
    expect(r.ok).toBe(false);
    expect(r.blockedReason).toBe("This text changed after it was checked, or the check expired. Run the check again.");
    expect(r.body).toBe("");
    expect(r.record).toBeNull();
  });

  it("step 2: text changed after the check is refused", async () => {
    const r = await run(request({ candidateText: `${GOOD} ` }));
    expect(r.blockedReason).toBe(EXPORT_REASONS.token);
  });

  it("step 2: an expired token (older than 6 h) is refused", async () => {
    const r = await run(request({ token: token(GOOD, "demo", {}, NOW.getTime() - 7 * 3600 * 1000) }));
    expect(r.blockedReason).toBe(EXPORT_REASONS.token);
  });

  it("step 2: a token signed with another key is refused", async () => {
    const forged = issueToken(gate(GOOD), "demo", Buffer.from("some-other-key-entirely-123456789"), NOW.getTime()) as string;
    expect((await run(request({ token: forged }))).blockedReason).toBe(EXPORT_REASONS.token);
  });

  it("step 3: simulation mode is refused", async () => {
    const r = await run(request({ token: token(GOOD, "simulation") }));
    expect(r.blockedReason).toBe("Simulation drafts cannot be exported.");
  });

  it("step 4: a channel other than the token's format is refused", async () => {
    const r = await run(request({ channel: "wea90" }));
    expect(r.blockedReason).toBe("This text was checked for a different format.");
  });

  it("step 5: rule checks failing on re-check are refused, even with a valid token", async () => {
    const r = await run(request({ candidateText: BAD, token: token(BAD) }));
    expect(r.blockedReason).toBe("Rule checks failed on re-check.");
  });

  it("step 6: UpdateLock blocks a simulated cancel / update of the demo alert with the simulated label", async () => {
    const c = await run(request({ demoSimulation: "cancelled" }));
    expect(c.ok).toBe(false);
    expect(c.blockedReason).toBe(COPY.simulatedLabel);
    expect(c.currency.status).toBe("simulated_cancelled");
    expect(c.record).toBeNull();
    const u = await run(request({ demoSimulation: "updated" }));
    expect(u.blockedReason).toBe(COPY.simulatedLabel);
    expect(u.currency.status).toBe("simulated_updated");
  });

  it("step 6: UpdateLock blocks live alerts that are cancelled, updated, expired or unknown", async () => {
    const live = (s: AlertCurrency["status"]) =>
      run(request({ token: token(GOOD, "live", { alertId: LIVE, alertVersion: "2026-12-13T06:00:00-05:00" }) }), deps(s));
    for (const s of ["cancelled", "updated", "expired", "unknown"] as const) {
      const r = await live(s);
      expect(r.ok, s).toBe(false);
      expect(r.currency.status).toBe(s);
      expect(r.blockedReason).toBe(CURRENCY_REASONS[s]);
    }
    const ok = await live("current");
    expect(ok.ok).toBe(true);
    expect(ok.currency.status).toBe("current");
  });

  it("step 6: demoSimulation is ignored for live ids", async () => {
    const r = await run(request({ token: token(GOOD, "live", { alertId: LIVE }), demoSimulation: "cancelled" }), deps("current"));
    expect(r.ok).toBe(true);
  });

  it("step 7: a rejected review is refused", async () => {
    const r = await run(request({ reviewer: { decision: "rejected", note: "Wrong district." } }));
    expect(r.ok).toBe(false);
    expect(r.blockedReason).toBe("Rejected by reviewer.");
    expect(r.currency.status).toBe("demo");
  });

  it("the first failing step wins", async () => {
    const everything = { channel: "wea90" as const, reviewer: { decision: "rejected" as const, note: "" }, demoSimulation: "cancelled" as const };
    expect((await run(request({ ...everything, candidateText: "changed" }))).blockedReason).toBe(EXPORT_REASONS.token);
    expect((await run(request({ ...everything, token: token(GOOD, "simulation") }))).blockedReason).toBe(EXPORT_REASONS.simulation);
    expect((await run(request(everything))).blockedReason).toBe(EXPORT_REASONS.channel);
    expect((await run(request({ ...everything, channel: "wea360", candidateText: BAD, token: token(BAD) }))).blockedReason).toBe(EXPORT_REASONS.rules);
    expect((await run(request({ ...everything, channel: "wea360" }))).blockedReason).toBe(COPY.simulatedLabel);
  });

  it("no UpdateLock or source lookup happens before the token, mode and channel pass", async () => {
    const calls: string[] = [];
    await run(request({ channel: "sms" }), deps("current", calls));
    expect(calls).toEqual([]);
  });

  it("a token with no alert (pasted source) cannot be re-checked and is refused", async () => {
    const r = await run(request({ token: token(GOOD, "live", { alertId: null, alertVersion: null }) }));
    expect(r.blockedReason).toBe(EXPORT_REASONS.noAlert);
  });

  it("a live alert whose source cannot be loaded is refused as unknown", async () => {
    const d = { ...deps(), loadSource: () => Promise.reject(new Error("NWS down")) };
    const r = await run(request({ token: token(GOOD, "live", { alertId: LIVE }) }), d);
    expect(r.blockedReason).toBe(CURRENCY_REASONS.unknown);
    expect(r.currency.status).toBe("unknown");
  });
});

describe("a valid demo export", () => {
  it("returns the body with COPY.exportHeader first and the 13.3 layout", async () => {
    const r = await run(request());
    expect(r.ok).toBe(true);
    expect(r.blockedReason).toBeNull();
    expect(r.header).toBe(COPY.exportHeader);
    expect(r.body.startsWith(COPY.exportHeader)).toBe(true);
    const lines = r.body.split("\n");
    expect(lines[0]).toBe(COPY.exportHeader);
    expect(lines[2]).toBe(GOOD);
    expect(lines[4]).toBe(`English back-translation (machine, for the reviewer): ${BACK}`);
    expect(lines[6]).toBe("Reviewer checklist:");
    expect(lines.slice(7, 7 + COPY.reviewerChecklist.length)).toEqual(COPY.reviewerChecklist.map((i) => `[ ] ${i}`));
    // cs from the token: skips are not counted (2 of 3 counted checks passed: pass, pass, warn).
    expect(r.body).toContain("Checks: 2/3 passed automated checks. Status: Passed automated checks");
    expect(r.body).toContain(`Verification hash: ${hashText(GOOD)}`);
    expect(r.body.endsWith(`Checked: 2026-12-13T06:55:00.000Z. Alert: ${DEMO} version ${DEMO_VERSION}.`)).toBe(true);
  });

  it("returns a VerificationRecord built from the token and the export-time re-checks", async () => {
    const r = await run(request());
    const rec = r.record;
    expect(rec).not.toBeNull();
    if (!rec) return;
    expect(rec).toMatchObject({
      recordVersion: 1,
      tool: "Last Mile",
      contractVersion: CONTRACT_VERSION,
      alertId: DEMO,
      alertVersion: DEMO_VERSION,
      languageCode: "vi",
      channel: "wea360",
      text: GOOD,
      textHash: hashText(GOOD),
      gateStatus: "passed_automated",
      modelIds: { generator: "gen-model", verifier: "ver-model", extractor: null },
      checkedAt: "2026-12-13T06:55:00.000Z",
      exportedAt: NOW.toISOString(),
      reviewer: { decision: "approved", note: "Read by a Vietnamese speaker." },
      limitations: COPY.limitations,
    });
    expect(rec.currency.status).toBe("demo");
    expect(rec.checks.filter((c) => c.layer === "rule").length).toBeGreaterThan(0);
    expect(rec.checks.some((c) => c.status === "fail")).toBe(false);
    expect(rec.checks.at(-1)).toEqual({
      id: "alert_current",
      layer: "export",
      status: "pass",
      label: "Alert still current",
      reason: "Historical replay. There is no live NWS message to compare.",
    });
  });

  it("says 'not available' when the token has no back-translation", async () => {
    const r = await run(request({ token: token(GOOD, "demo", { backTranslation: null }) }));
    expect(r.body).toContain("English back-translation (machine, for the reviewer): not available");
  });
});

describe("POST /api/export (route, real server wiring)", () => {
  const post = (body: unknown, raw = false) =>
    postExport(
      new NextRequest("http://localhost:3000/api/export", {
        method: "POST",
        body: raw ? (body as string) : JSON.stringify(body),
        headers: { "content-type": "application/json" },
      }),
    );
  // The route signs and verifies with the server key (dev key in tests), so issue with the default key.
  const serverToken = (text: string, mode: DataMode = "demo") => issueToken(gate(text), mode) as string;

  it("a valid demo export returns ok with the header first", async () => {
    const res = await post({ candidateText: GOOD, token: serverToken(GOOD), channel: "wea360", reviewer: { decision: "approved", note: "" } });
    expect(res.status).toBe(200);
    const r = ExportResultSchema.parse(await res.json());
    expect(r.ok).toBe(true);
    expect(r.body.split("\n")[0]).toBe(COPY.exportHeader);
    expect(r.currency.status).toBe("demo");
  });

  it("demoSimulation 'cancelled' is blocked with the simulated label", async () => {
    const res = await post({ candidateText: GOOD, token: serverToken(GOOD), channel: "wea360", reviewer: { decision: "approved", note: "" }, demoSimulation: "cancelled" });
    const r = ExportResultSchema.parse(await res.json());
    expect(r.ok).toBe(false);
    expect(r.blockedReason).toBe(COPY.simulatedLabel);
    expect(r.currency.status).toBe("simulated_cancelled");
    expect(r.record).toBeNull();
  });

  it("refusals are 200 with ok: false; bad input is 400", async () => {
    const stub = await post({ candidateText: "x", token: "STUB-TOKEN", channel: "wea360", reviewer: { decision: "approved", note: "" } });
    expect(stub.status).toBe(200);
    expect(ExportResultSchema.parse(await stub.json()).blockedReason).toBe(EXPORT_REASONS.token);
    expect((await post("{not json", true)).status).toBe(400);
    expect((await post({ candidateText: "", token: "t", channel: "fax" })).status).toBe(400);
  });
});
