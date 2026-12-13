import { describe, expect, it } from "vitest";
import type { AlertFacts, CheckResult } from "@/contracts";
import {
  backMarks,
  compareFacts,
  humanizeKey,
  humanizeNote,
  humanizeText,
  orderedGroups,
  shownGroupOf,
  storyLine,
  whyBlocked,
  WHY_COPY,
  writerClaim,
} from "@/features/translate/logic";
import { EMPTY_REVIEW, approvedFor, reviewReducer, reviewView } from "@/features/translate/review";

const row = (id: CheckResult["id"], status: CheckResult["status"], layer: CheckResult["layer"] = "rule", reason = "ok"): CheckResult => ({ id, status, layer, label: id, reason });

describe("gate layout: failures first, could-not-run grouped, passes collapsed", () => {
  const checks = [
    row("hazard_term", "pass"),
    row("location", "pass"),
    row("negation_marker", "fail", "rule", "The original says DO NOT; this text has 1 negation word(s) and needs 2."),
    row("fact_hazard", "skip", "model", "model check unavailable (no API key)"),
    row("fact_location", "skip", "model", "model check unavailable (no API key)"),
    row("glossary", "warn"),
  ];
  const groups = orderedGroups(checks);

  it("orders fail, then could not run, then warn, then pass", () => {
    expect(groups.map((g) => g.status)).toEqual(["fail", "could_not_run", "warn", "pass", "pass"]);
    expect(groups[0]!.key).toBe("negation");
  });
  it("pulls every could-not-run row into one group and never mixes them with passes", () => {
    const notRun = groups.find((g) => g.key === "not_run")!;
    expect(notRun.checks.map((c) => c.id)).toEqual(["fact_hazard", "fact_location"]);
    expect(groups.filter((g) => g.key !== "not_run").flatMap((g) => g.checks).some((c) => c.status === "skip")).toBe(false);
    expect(shownGroupOf(checks[3]!)).toBe("not_run");
    expect(shownGroupOf(checks[0]!)).toBe("hazard");
  });
  it("keeps every row exactly once", () => {
    expect(groups.flatMap((g) => g.checks)).toHaveLength(checks.length);
  });
});

describe("why blocked", () => {
  it("is null for a pass and lists the server's failing rows for a failure", () => {
    expect(whyBlocked({ status: "passed_automated", checks: [row("location", "pass")] })).toBeNull();
    const w = whyBlocked({ status: "failed", checks: [row("location", "pass"), row("negation_marker", "fail", "rule", "dropped do_not_travel_or_drive")] })!;
    expect(w.reasons.map((r) => r.id)).toEqual(["negation_marker"]);
    expect(w.reasons[0]!.reason).toBe("dropped “do not travel / drive” warning");
  });
  it("has plain wording for every failing rule id", () => {
    expect(WHY_COPY.negation_marker?.headline).toBe("A “do not” warning was dropped");
    expect(WHY_COPY.fact_negation?.action).toMatch(/do not drive into flood water/);
  });
});

describe("raw keys become words", () => {
  it("maps the ui-copy enums", () => {
    expect(humanizeKey("higher_lower")).toBe("higher vs. lower ground");
    expect(humanizeKey("do_not_travel_or_drive")).toBe("“do not travel / drive” warning");
    expect(humanizeKey("expiry_time")).toBe("expiration time");
    expect(humanizeText("missing move_higher_ground")).toBe("missing “move to higher ground” instruction");
  });
});

describe("back-translation compared fact by fact", () => {
  const src: AlertFacts = {
    hazard: "flash flood",
    locations: ["New York City"],
    directions: [],
    times: ["until 1130 PM EDT"],
    numbers: [],
    actions: [
      { verb: "turn", object: "around", negated: false },
      { verb: "drive", object: "into flood water", negated: true },
    ],
  };
  const back: AlertFacts = {
    hazard: "sudden flood",
    locations: ["New York City"],
    directions: [],
    times: ["until 1130 PM EDT"],
    numbers: [],
    actions: [
      { verb: "turn", object: "around", negated: false },
      { verb: "drive", object: null, negated: true },
    ],
  };

  it("never highlights an exact match, even under a pass", () => {
    const rows = compareFacts(src, back, [row("fact_hazard", "pass", "model"), row("fact_location", "pass", "model"), row("fact_protective_action", "pass", "model"), row("fact_negation", "pass", "model")]);
    const exact = rows.filter((r) => r.match === "exact").map((r) => r.source);
    expect(exact).toEqual(expect.arrayContaining(["New York City", "until 1130 PM EDT", "turn around"]));
    expect(backMarks(rows, back).map((m) => m.term)).not.toContain("New York City");
    expect(rows.find((r) => r.category === "hazard")!.match).toBe("paraphrase");
  });
  it("marks a mismatch only when the server's meaning check failed, and pairs the right item", () => {
    const rows = compareFacts(src, back, [row("fact_hazard", "pass", "model"), row("fact_protective_action", "pass", "model"), row("fact_negation", "fail", "model")]);
    const neg = rows.find((r) => r.source === "do not drive into flood water")!;
    expect(neg.match).toBe("mismatch");
    expect(neg.back).toEqual(["do not drive"]);
    expect(neg.checkId).toBe("fact_negation");
    expect(rows.filter((r) => r.match === "mismatch")).toHaveLength(1);
  });
  it("says 'not compared' when the AI check did not run", () => {
    const rows = compareFacts(src, back, [row("fact_hazard", "skip", "model", "model check unavailable (no API key)")]);
    expect(rows.find((r) => r.category === "hazard")!.match).toBe("not_compared");
  });
});

describe("one vocabulary for server notes and the writer's claim", () => {
  it("shows Eastern Time and one display name per model", () => {
    const n = humanizeNote("Precomputed on 2026-12-13T14:32:03.917Z with generator gemini-3.5-flash-lite, verifier claude:claude-sonnet-5-5, extractor groq:openai/gpt-oss-120b, 3 attempt(s). Model output not edited.");
    expect(n).toBe("Precomputed on Dec 13, 2026, 9:32 AM ET with writer gemini-3.5-flash-lite, checker Claude Sonnet 5.5 (Anthropic), fact reader gpt-oss-120b (on Groq), 3 attempts. Model output not edited.");
  });
  it("labels the trim report as words and surfaces a self-contradiction", () => {
    const c = writerClaim({ kept: ["protective_action", "context"], dropped: ["context", "direction"], note: "" })!;
    expect(c.kept).toEqual(["protective action"]);
    expect(c.dropped).toEqual(["direction"]);
    expect(c.both).toEqual(["context"]);
    expect(writerClaim(null)).toBeNull();
  });
});

describe("the story line is built only from server verdicts", () => {
  it("never names a pass that was not returned", () => {
    expect(storyLine("Vietnamese", [{ format: "wea360", status: "passed_automated", reason: null }, { format: "sms", status: "failed", reason: "x" }, { format: "radio", status: null, reason: null }])).toBe(
      "Vietnamese passed automated checks at 360; blocked at SMS.",
    );
    expect(storyLine("Bengali", [{ format: "wea360", status: null, reason: null }])).toBeNull();
  });
});

describe("review is tied to the exact message version", () => {
  const at = "2026-12-13T15:00:00.000Z";
  it("an approval applies to its own hash only", () => {
    let r = reviewReducer(EMPTY_REVIEW, { type: "submit", versionHash: "aaa", reviewerId: "m-1", actorId: "m-2", at });
    r = reviewReducer(r, { type: "decide", decision: "approved", versionHash: "aaa", actorId: "m-1", at });
    expect(approvedFor(r, "aaa")).toBe(true);
    expect(approvedFor(r, "bbb")).toBe(false);
    expect(reviewView(r, null)).toBe("stale");
  });
  it("a decision for a different version is ignored", () => {
    const r = reviewReducer(EMPTY_REVIEW, { type: "submit", versionHash: "aaa", reviewerId: null, actorId: null, at });
    expect(reviewReducer(r, { type: "decide", decision: "approved", versionHash: "bbb", actorId: null, at })).toBe(r);
  });
});
