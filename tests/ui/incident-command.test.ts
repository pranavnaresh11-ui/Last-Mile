import { describe, expect, it } from "vitest";
import { auditCsv, parseMessageParam, parseTab, shortHash } from "@/features/incident/logic";
import { approveBlockedReason, assignReviewer, decide, emptyReview, exportReadiness, hasCurrentApproval, reconcileWithVersion, type VersionFacts } from "@/features/incident/review";
import type { IncidentEvent } from "@/stores/incidentLog";

describe("incident command review and export honesty rules", () => {
  const passedVer: VersionFacts = { textHash: "hash-v1", passed: true, tokenHeld: true };
  const failedVer: VersionFacts = { textHash: "hash-v1", passed: false, tokenHeld: false };

  it("blocks approval unless checks passed, token is held, and reviewer is assigned", () => {
    const empty = emptyReview("vi", "wea360");
    expect(approveBlockedReason(empty, failedVer)).not.toBeNull();
    expect(approveBlockedReason(empty, passedVer)).toMatch(/Assign a reviewer/i);

    const assigned = assignReviewer(empty, "m-tran", "m-okafor", "2026-12-13T15:00:00Z");
    expect(approveBlockedReason(assigned, passedVer)).toBeNull();

    const approved = decide(assigned, passedVer, "approved", "Checked phrasing", "2026-12-13T15:01:00Z");
    expect(approved.ok).toBe(true);
    if (approved.ok) {
      expect(hasCurrentApproval(approved.review, passedVer)).toBe(true);
      expect(exportReadiness(approved.review, passedVer, "Passed automated checks").kind).toBe("ready");

      // Changing the text clears prior approval immediately
      const v2: VersionFacts = { textHash: "hash-v2", passed: true, tokenHeld: true };
      const reconciled = reconcileWithVersion(approved.review, v2, "2026-12-13T15:02:00Z");
      expect(reconciled.state).toBe("pending");
      expect(hasCurrentApproval(reconciled, v2)).toBe(false);
      expect(exportReadiness(reconciled, v2, "Passed automated checks").kind).toBe("needs_approval");
    }
  });

  it("parses tabs, message params, and exports CSV audit log", () => {
    expect(parseTab("reviews")).toBe("reviews");
    expect(parseTab("invalid")).toBe("overview");
    expect(parseMessageParam("vi-wea360")).toEqual({ languageCode: "vi", format: "wea360" });
    expect(shortHash("abcdef1234567890")).toBe("abcdef1234");
    const csv = auditCsv([
      { id: "e1", incidentId: "demo-ida-nyc-2021", kind: "export_prepared", at: "2026-12-13T15:00:00Z", origin: "server", textHash: "abc123" } as IncidentEvent,
    ]);
    expect(csv).toContain("export_prepared");
    expect(csv).toContain("abc123");
  });
});
