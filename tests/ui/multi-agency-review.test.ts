import { describe, expect, it } from "vitest";
import { ComposeResultSchema, ExportResultSchema, type GateResult } from "@/contracts";
import composePass from "@/contracts/fixtures/compose-pass.json";
import exportOk from "@/contracts/fixtures/export-ok.json";
import { hashText } from "@/core/gate/status";
import {
  addComment,
  addTrailEntry,
  attachRecord,
  commentsFor,
  mergeReviews,
  newReview,
  parseReviewFile,
  reviewFilename,
  reviewSummary,
  subjectFromGate,
  textMatchesHash,
  withSubject,
  type Participant,
  type ReviewFile,
} from "@/features/review/logic";
import { canExport } from "@/features/studio/logic";

const fixture = ComposeResultSchema.parse(composePass).final;
const TEXT = "এখনই উঁচু স্থানে যান। বন্যার পানিতে গাড়ি চালাবেন না।";
function gate(over: Partial<GateResult> = {}): GateResult {
  const candidateText = over.candidateText ?? TEXT;
  return { ...fixture, candidateText, textHash: hashText(candidateText), precomputed: false, token: null, checkedAt: "2026-12-13T10:00:00Z", ...over };
}
const T0 = "2026-12-13T10:05:00Z";
const drafter: Participant = { name: "Ana", role: "drafter", agency: "County OEM" };
const reviewer: Participant = { name: "Bo", role: "reviewer", agency: "City EM" };
const approver: Participant = { name: "Cy", role: "approver", agency: "" };

function unwrap(r: { ok: true; file: ReviewFile } | { ok: false; error: string }): ReviewFile {
  if (!r.ok) throw new Error(r.error);
  return r.file;
}

describe("review file", () => {
  const base = newReview(subjectFromGate(gate()), T0);

  it("copies the server's rows without details and keeps the text hash", () => {
    expect(base.subject.checks).toHaveLength(fixture.checks.length);
    expect(base.subject.checks.every((c) => !("detail" in c))).toBe(true);
    expect(textMatchesHash(base.subject)).toBe(true);
    expect(textMatchesHash({ ...base.subject, text: `${TEXT}!` })).toBe(false);
  });

  it("adds comments per check row and on the whole text", () => {
    const row = fixture.checks[0]!.id;
    let f = unwrap(addComment(base, reviewer, row, "  Check the place name. ", T0, "c1"));
    f = unwrap(addComment(f, drafter, null, "Ready.", T0, "c2"));
    expect(commentsFor(f, row).map((c) => c.body)).toEqual(["Check the place name."]);
    expect(commentsFor(f, null)).toHaveLength(1);
    expect(addComment(base, reviewer, "not_a_row", "x", T0).ok).toBe(false);
    expect(addComment(base, reviewer, null, "   ", T0).ok).toBe(false);
    expect(addComment(base, { ...reviewer, name: " " }, null, "x", T0).ok).toBe(false);
  });

  it("limits actions to the self-declared role", () => {
    expect(addTrailEntry(base, drafter, "approved", "", T0).ok).toBe(false);
    expect(addTrailEntry(base, reviewer, "approved", "", T0).ok).toBe(false);
    expect(addTrailEntry(base, approver, "reviewed", "", T0).ok).toBe(false);
    expect(addTrailEntry(base, approver, "rejected", "", T0).ok).toBe(false); // a reason is required
    expect(addTrailEntry(base, approver, "approved", "", T0).ok).toBe(true);
  });

  it("summarizes the latest decision on the current text only", () => {
    expect(reviewSummary(base).state).toBe("none");
    let f = unwrap(addTrailEntry(base, drafter, "submitted", "", T0, "t1"));
    f = unwrap(addTrailEntry(f, reviewer, "changes_requested", "Fix the time.", T0, "t2"));
    expect(reviewSummary(f)).toMatchObject({ state: "changes_requested", text: "Changes requested by Bo (City EM)" });
    f = unwrap(addTrailEntry(f, approver, "approved", "", "2026-12-13T10:06:00Z", "t3"));
    expect(reviewSummary(f)).toMatchObject({ state: "approved", text: "Approved for relay by Cy" });
    // New text from the server: the old approval stays in the trail but no longer counts.
    const moved = withSubject(f, subjectFromGate(gate({ candidateText: "নতুন লেখা।", checkedAt: "2026-12-13T11:00:00Z" })), T0);
    expect(moved.trail).toHaveLength(3);
    expect(reviewSummary(moved).state).toBe("none");
  });

  it("approval never makes text exportable: export still needs a signed server pass", () => {
    const failed = gate({ status: "failed", token: null });
    let f = newReview(subjectFromGate(failed), T0);
    f = unwrap(addTrailEntry(f, approver, "approved", "", T0));
    expect(reviewSummary(f).state).toBe("approved");
    expect(canExport({ text: failed.candidateText, gate: failed, checkedText: failed.candidateText, compose: null }, "wea360")).toBe(false);
  });

  it("attaches the server's export record only for the same text and format", () => {
    const rec = ExportResultSchema.parse(exportOk).record!;
    const mine = { ...rec, text: TEXT, textHash: hashText(TEXT), channel: "wea360" as const };
    expect(unwrap(attachRecord(base, mine, T0)).exportRecord).toEqual(mine);
    expect(attachRecord(base, rec, T0).ok).toBe(false);
    expect(attachRecord(base, { ...mine, channel: "sms" }, T0).ok).toBe(false);
  });

  it("round-trips as JSON and merges another agency's copy", () => {
    const a = unwrap(addComment(base, reviewer, null, "From A", "2026-12-13T10:01:00Z", "a1"));
    const b = unwrap(addTrailEntry(unwrap(addComment(base, drafter, null, "From B", "2026-12-13T10:00:30Z", "b1")), approver, "approved", "", T0, "b2"));
    const parsed = parseReviewFile(JSON.stringify(b));
    expect(parsed.ok).toBe(true);
    const merged = unwrap(mergeReviews(a, parsed.ok ? parsed.file : b, T0));
    expect(merged.comments.map((c) => c.id)).toEqual(["b1", "a1"]);
    expect(merged.trail.map((t) => t.id)).toEqual(["b2"]);
    const other = newReview(subjectFromGate(gate({ candidateText: "অন্য।" })), T0);
    expect(mergeReviews(a, other, T0).ok).toBe(false);
  });

  it("refuses broken files", () => {
    expect(parseReviewFile("nope").ok).toBe(false);
    expect(parseReviewFile(JSON.stringify({ ...base, kind: "x" })).ok).toBe(false);
  });

  it("names the file after alert, language and format", () => {
    expect(reviewFilename({ alertId: "urn:oid:2.49/x", languageCode: "bn", format: "wea360" })).toBe("lastmile-review-urn_oid_2.49_x-bn-wea360.json");
  });
});
