// BUILD_SPEC 13.1 mandatory token tests.
import { describe, expect, it } from "vitest";
import { CONTRACT_VERSION, type GateResult } from "@/contracts";
import { hashText } from "@/core/gate";
import { TOKEN_MAX_AGE_SECONDS, issueToken, signingKey, verifyToken } from "@/core/security/token";

const KEY = Buffer.from("test-secret-32-bytes-long-enough!!", "utf8");
const TEXT = "Hãy di chuyển lên vùng đất cao ngay.";
const NOW = Date.UTC(2026, 11, 13, 7, 0, 0);

function gate(status: GateResult["status"] = "passed_automated"): Omit<GateResult, "token" | "cached" | "precomputed"> {
  return {
    contractVersion: CONTRACT_VERSION,
    status,
    rulesOnlyStatus: status,
    checks: [{ id: "char_limit", layer: "rule", status: "pass", label: "Fits", reason: "Fits." }],
    candidateText: TEXT,
    textHash: hashText(TEXT),
    languageCode: "vi",
    format: "wea360",
    alertId: "demo-ida-nyc-2021",
    alertVersion: "1",
    sourceFacts: null,
    backTranslation: "Move to higher ground now.",
    backFacts: null,
    charCount: { graphemes: 1, codeUnits: 1, words: 1, encoding: "UCS2", smsSegments: null, limit: 360, unit: "characters", measured: 1, overBy: 0 },
    modelIds: { generator: "g", verifier: "v", extractor: "v" },
    checkedAt: new Date(NOW).toISOString(),
  };
}

describe("verification token", () => {
  it("a valid token passes", () => {
    const t = issueToken(gate(), "demo", KEY, NOW)!;
    const r = verifyToken(t, TEXT, KEY, NOW + 1000);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.payload).toMatchObject({ v: 1, l: "vi", f: "wea360", m: "demo", a: "demo-ida-nyc-2021", cs: { passed: 1, total: 1 } });
    expect(t.length).toBeLessThan(4096);
  });
  it("a changed text fails", () => {
    const t = issueToken(gate(), "demo", KEY, NOW)!;
    expect(verifyToken(t, `${TEXT} `, KEY, NOW)).toEqual({ ok: false, reason: "text_changed" });
  });
  it("a changed payload field fails", () => {
    const t = issueToken(gate(), "demo", KEY, NOW)!;
    const [body, sig] = t.split(".") as [string, string];
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    payload.f = "wea90";
    const forged = `${Buffer.from(JSON.stringify(payload)).toString("base64url")}.${sig}`;
    expect(verifyToken(forged, TEXT, KEY, NOW)).toEqual({ ok: false, reason: "signature" });
  });
  it("an expired token fails", () => {
    const t = issueToken(gate(), "demo", KEY, NOW)!;
    expect(verifyToken(t, TEXT, KEY, NOW + (TOKEN_MAX_AGE_SECONDS + 1) * 1000)).toEqual({ ok: false, reason: "expired" });
  });
  it("a token from another key fails", () => {
    const t = issueToken(gate(), "demo", KEY, NOW)!;
    expect(verifyToken(t, TEXT, Buffer.from("other"), NOW).ok).toBe(false);
  });
  it("is issued only for passed_automated", () => {
    expect(issueToken(gate("needs_human"), "demo", KEY, NOW)).toBeNull();
    expect(issueToken(gate("failed"), "demo", KEY, NOW)).toBeNull();
  });
  it("refuses to sign without a secret in production", () => {
    expect(signingKey({ NODE_ENV: "production" })).toBeNull();
    expect(issueToken(gate(), "demo", null, NOW)).toBeNull();
    expect(signingKey({ NODE_ENV: "development" })).not.toBeNull();
  });
});
