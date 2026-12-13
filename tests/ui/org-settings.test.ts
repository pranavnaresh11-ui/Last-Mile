import { describe, expect, it } from "vitest";
import type { HealthResponse } from "@/contracts";
import { DEMO_MEMBERS } from "@/demo";
import { approvalBlocked, parseOrgTab, removalBlocked, roleChangeBlocked } from "@/features/organization/logic";
import { UNBUILT_SERVICES, feedService, formatBytes, languageCoverage, localDataRows, modelProvider, modelServices, parseSection, sameModelForBothRoles } from "@/features/settings/logic";

describe("settings pure logic", () => {
  it("parses valid settings sections and falls back to profile", () => {
    expect(parseSection("services")).toBe("services");
    expect(parseSection("data")).toBe("data");
    expect(parseSection("unknown")).toBe("profile");
    expect(parseSection(undefined)).toBe("profile");
  });

  it("derives real model service states from /api/health without inventing connectivity", () => {
    const health = {
      liveGenerationEnabled: true,
      modelChecksAvailable: true,
      models: { generator: "gemini-3.5-flash-lite", verifier: "claude:claude-sonnet-5-5" },
      budget: { modelCallsRemainingToday: 420 },
    } as unknown as HealthResponse;
    const rows = modelServices(health);
    expect(rows.map((r) => r.state)).toEqual(["connected", "connected"]);
    expect(modelProvider("claude:claude-sonnet-5-5")).toBe("Anthropic");
    expect(modelProvider("groq:openai/gpt-oss-120b")).toBe("Groq");
    expect(modelProvider("gemini-3.5-flash-lite")).toBe("Google Gemini");
    expect(sameModelForBothRoles(health)).toBe(false);

    const missing = {
      liveGenerationEnabled: false,
      modelChecksAvailable: false,
      models: { generator: null, verifier: null },
      budget: { modelCallsRemainingToday: null },
    } as unknown as HealthResponse;
    expect(modelServices(missing).map((r) => r.state)).toEqual(["not_configured", "not_configured"]);
  });

  it("reports NWS feed staleness, offline, and live states honestly", () => {
    expect(feedService({ status: "pending" }, () => null).state).toBe("checking");
    expect(feedService({ status: "error", message: "timeout" }, () => null).state).toBe("unreachable");
    expect(
      feedService(
        { status: "success", data: { stale: true, fetchedAt: "2026-12-13T14:00:00Z", alerts: [], warnings: [], dataMode: "stale" } },
        () => "9:00 AM ET",
      ).state,
    ).toBe("stale");
    expect(
      feedService(
        { status: "success", data: { stale: false, fetchedAt: "2026-12-13T14:00:00Z", alerts: [], warnings: [], dataMode: "live" } },
        () => "9:00 AM ET",
      ).state,
    ).toBe("connected");
  });

  it("formats sourcing coverage, local storage sizes, and lists unbuilt services plainly", () => {
    const cov = languageCoverage({
      glossary: { sourced: 12, total: 14, needsReview: 2 },
      negationMarkers: { sourced: 5, count: 5 },
      directionPairs: { sourced: 4, count: 4 },
    });
    expect(cov.glossary).toBe("12 of 14 glossary terms sourced");
    expect(cov.wordLists).toContain("5 of 5 negation words sourced");
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(2048)).toBe("2.0 kB");
    expect(localDataRows(() => null).every((r) => r.bytes === null)).toBe(true);
    expect(UNBUILT_SERVICES.length).toBeGreaterThanOrEqual(4);
  });
});

describe("organization guardrails", () => {
  it("parses valid org tabs and prevents removing the last incident lead", () => {
    expect(parseOrgTab("reviews")).toBe("reviews");
    expect(parseOrgTab("bad")).toBe("overview");

    const eastbank = DEMO_MEMBERS.filter((m) => m.orgId === "org-eastbank").map((m) => ({
      ...m,
      local: false,
      originalRole: m.role,
    }));
    expect(roleChangeBlocked(eastbank, "m-okafor", "observer")).not.toBeNull();
    expect(removalBlocked(eastbank, "m-okafor", [], "m-okafor")).not.toBeNull();
  });

  it("blocks human approval when gate failed or token is missing", () => {
    expect(approvalBlocked(null)).not.toBeNull();
    expect(
      approvalBlocked({
        status: "failed",
        hasToken: false,
        textHash: "abc",
        failed: [{ label: "Protective action", reason: "dropped" }],
        couldNotRun: 0,
        checkedAt: "2026-12-13T15:00:00Z",
        candidateText: "sample",
        note: null,
      }),
    ).not.toBeNull();
    expect(
      approvalBlocked({
        status: "passed_automated",
        hasToken: true,
        textHash: "abc",
        failed: [],
        couldNotRun: 0,
        checkedAt: "2026-12-13T15:00:00Z",
        candidateText: "sample",
        note: null,
      }),
    ).toBeNull();
  });
});
