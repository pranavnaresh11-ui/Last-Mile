import { beforeEach, describe, expect, it } from "vitest";
import type { CheckResult } from "@/contracts";
import { formatTally, labelForGateStatus, tallyChecks, toneForGateStatus, useTimelineStore } from "@/stores/timeline";

const CHECKS: CheckResult[] = [
  { id: "char_limit", layer: "rule", status: "pass", label: "Fits the limit", reason: "ok" },
  { id: "encoding", layer: "rule", status: "warn", label: "Safe characters", reason: "UCS-2" },
  { id: "negation_marker", layer: "rule", status: "fail", label: '"Do not" kept', reason: "missing" },
  { id: "back_translation", layer: "model", status: "skip", label: "Back-translation", reason: "no key" },
];

describe("Incident timeline store (BUILD_SPEC 16.4)", () => {
  beforeEach(() => {
    useTimelineStore.getState().clearAll();
  });

  it("tallies passed, failed, warned, and skipped/could-not-run checks accurately", () => {
    expect(tallyChecks(CHECKS)).toEqual({ passed: 1, failed: 1, warned: 1, couldNotRun: 1 });
    expect(formatTally(CHECKS)).toBe("1 passed, 1 failed, 1 warn, 1 skipped/could not run");
  });

  it("maps gate status to honest labels and tones", () => {
    expect(labelForGateStatus("passed_automated")).toBe("Passed automated checks");
    expect(toneForGateStatus("passed_automated")).toBe("pass");
    expect(toneForGateStatus("failed")).toBe("fail");
    expect(toneForGateStatus("needs_human")).toBe("warn");
  });

  it("records per-alert events in order and deduplicates by dedupeKey", () => {
    const { record } = useTimelineStore.getState();
    record({
      alertId: "demo-ida-nyc-2021",
      kind: "impact",
      tone: "neutral",
      title: "Impact estimated",
      detail: "929,533 non-Spanish LEP",
      dedupeKey: "impact:demo-ida-nyc-2021:929533",
    });
    record({
      alertId: "demo-ida-nyc-2021",
      kind: "impact",
      tone: "neutral",
      title: "Impact estimated",
      detail: "929,533 non-Spanish LEP",
      dedupeKey: "impact:demo-ida-nyc-2021:929533",
    });
    record({
      alertId: "demo-ida-nyc-2021",
      kind: "edit_closed_export",
      tone: "warn",
      title: "Draft edited — export closed",
      detail: "BN · wea360",
    });
    record({
      alertId: "other-alert",
      kind: "export_blocked",
      tone: "fail",
      title: "Export blocked",
      detail: "Alert cancelled",
    });

    const ida = useTimelineStore.getState().byAlert["demo-ida-nyc-2021"] ?? [];
    expect(ida).toHaveLength(2);
    expect(ida.map((e) => e.kind)).toEqual(["impact", "edit_closed_export"]);
    expect(useTimelineStore.getState().byAlert["other-alert"]).toHaveLength(1);

    useTimelineStore.getState().clear("demo-ida-nyc-2021");
    expect(useTimelineStore.getState().byAlert["demo-ida-nyc-2021"]).toBeUndefined();
    expect(useTimelineStore.getState().byAlert["other-alert"]).toHaveLength(1);
  });
});
