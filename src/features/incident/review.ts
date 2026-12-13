import type { Format } from "@/contracts";

/**
 * Human review of one message (language + format), kept in this browser session.
 * Pure rules, no storage: the store in src/stores/incidentWorkspace.ts applies them.
 *
 * The rules that protect the honesty of an approval:
 *  1. An approval is for one exact text version (the server's sha256 text hash). It never carries over.
 *  2. Only a version that passed the server's automated checks, with a server-signed token in hand, can be approved.
 *  3. When the checked text changes, every decision made for the old version is cleared.
 *  4. A reviewer can always reject or ask for changes, with a note that says why.
 */
export type ReviewState = "unrequested" | "pending" | "approved" | "rejected" | "changes_requested";
export type ReviewDecision = "approved" | "rejected" | "changes_requested";

export interface ReviewHistoryEntry {
  at: string;
  action: "assigned" | "requested" | ReviewDecision | "cleared";
  /** Sample person (src/demo member id) the action was taken as. */
  actorId: string | null;
  textHash: string | null;
  note: string;
}

export interface ReviewRecord {
  languageCode: string;
  format: Format;
  /** Sample person (src/demo member id). */
  reviewerId: string | null;
  requestedById: string | null;
  state: ReviewState;
  /** The exact version the request or decision is for. Null: requested before any draft existed. */
  textHash: string | null;
  note: string;
  requestedAt: string | null;
  decidedAt: string | null;
  /** True when the assignment came from the sample workflow in src/demo (labeled DEMO DATA). */
  seeded: boolean;
  history: ReviewHistoryEntry[];
}

/** What the server said about the current version of the message, as far as this session knows. */
export interface VersionFacts {
  /** Hash of the latest checked text, or null when there is no draft in this session. */
  textHash: string | null;
  /** The server's status for that text was "passed_automated". */
  passed: boolean;
  /** A server-signed token for that exact text is held in memory right now. */
  tokenHeld: boolean;
}

export const NO_VERSION: VersionFacts = { textHash: null, passed: false, tokenHeld: false };

export function emptyReview(languageCode: string, format: Format): ReviewRecord {
  return { languageCode, format, reviewerId: null, requestedById: null, state: "unrequested", textHash: null, note: "", requestedAt: null, decidedAt: null, seeded: false, history: [] };
}

/** True when the record's decision or request is about the version on screen. */
export function isForCurrentVersion(review: Pick<ReviewRecord, "textHash">, version: VersionFacts): boolean {
  return review.textHash !== null && review.textHash === version.textHash;
}

/** Why "Approve" is closed, in plain words. Null when it is open. */
export function approveBlockedReason(review: ReviewRecord, version: VersionFacts): string | null {
  if (!version.textHash) return "There is no checked draft to approve yet.";
  if (!version.passed) return "Approval opens only for a version that passed the automated checks. This one did not.";
  if (!version.tokenHeld) return "This server issued no signed pass for this text in this session. Check the text again in the workspace first.";
  if (!review.reviewerId) return "Assign a reviewer first.";
  return null;
}

/** A decision needs a reviewer and a draft; rejections and change requests also need a reason. */
export function decisionBlockedReason(review: ReviewRecord, version: VersionFacts, decision: ReviewDecision, note: string): string | null {
  if (decision === "approved") return approveBlockedReason(review, version);
  if (!version.textHash) return "There is no checked draft to review yet.";
  if (!review.reviewerId) return "Assign a reviewer first.";
  if (!note.trim()) return decision === "rejected" ? "Say why it is rejected, so the next draft can fix it." : "Say what should change.";
  return null;
}

export function assignReviewer(review: ReviewRecord, reviewerId: string | null, actorId: string | null, at: string): ReviewRecord {
  if (review.reviewerId === reviewerId) return review;
  // A new reviewer has decided nothing: any earlier decision belonged to someone else.
  const hadDecision = review.state === "approved" || review.state === "rejected" || review.state === "changes_requested";
  return {
    ...review,
    reviewerId,
    seeded: false,
    state: reviewerId === null ? "unrequested" : hadDecision ? "pending" : review.state,
    decidedAt: hadDecision ? null : review.decidedAt,
    history: [...review.history, { at, action: "assigned", actorId, textHash: review.textHash, note: "" }],
  };
}

export function requestReview(review: ReviewRecord, version: VersionFacts, actorId: string | null, note: string, at: string): ReviewRecord {
  return {
    ...review,
    state: "pending",
    textHash: version.textHash,
    requestedById: actorId,
    requestedAt: at,
    decidedAt: null,
    note: note.trim(),
    history: [...review.history, { at, action: "requested", actorId, textHash: version.textHash, note: note.trim() }],
  };
}

export type DecisionOutcome = { ok: true; review: ReviewRecord } | { ok: false; reason: string };

export function decide(review: ReviewRecord, version: VersionFacts, decision: ReviewDecision, note: string, at: string): DecisionOutcome {
  const blocked = decisionBlockedReason(review, version, decision, note);
  if (blocked) return { ok: false, reason: blocked };
  return {
    ok: true,
    review: {
      ...review,
      state: decision,
      textHash: version.textHash,
      decidedAt: at,
      note: note.trim(),
      history: [...review.history, { at, action: decision, actorId: review.reviewerId, textHash: version.textHash, note: note.trim() }],
    },
  };
}

/**
 * Rule 3: the checked text changed, so a decision for the old version no longer applies.
 * Returns the same object when nothing needs to change.
 */
export function reconcileWithVersion(review: ReviewRecord, version: VersionFacts, at: string): ReviewRecord {
  if (!version.textHash) return review;
  if (review.state === "unrequested") return review;
  if (review.textHash === version.textHash) return review;
  if (review.textHash === null) {
    // Requested before a draft existed: bind the open request to the first real version.
    return review.state === "pending" ? { ...review, textHash: version.textHash } : review;
  }
  const hadDecision = review.state !== "pending";
  return {
    ...review,
    state: "pending",
    textHash: version.textHash,
    decidedAt: null,
    history: hadDecision
      ? [...review.history, { at, action: "cleared", actorId: null, textHash: review.textHash, note: "The text changed, so the earlier decision no longer applies." }]
      : review.history,
  };
}

/** The approval that export may rely on: approved, and for exactly this version. */
export function hasCurrentApproval(review: ReviewRecord | undefined, version: VersionFacts): boolean {
  return Boolean(review && review.state === "approved" && isForCurrentVersion(review, version));
}

export type ExportReadiness =
  | { kind: "ready" }
  | { kind: "no_draft"; reason: string }
  | { kind: "blocked_checks"; reason: string }
  | { kind: "needs_token"; reason: string }
  | { kind: "needs_approval"; reason: string }
  | { kind: "rejected"; reason: string };

/** What stands between a message and "Prepare export". The server re-checks everything anyway. */
export function exportReadiness(review: ReviewRecord | undefined, version: VersionFacts, gateWord: string | null): ExportReadiness {
  if (!version.textHash) return { kind: "no_draft", reason: "No checked draft in this session." };
  if (!version.passed) return { kind: "blocked_checks", reason: `${gateWord ?? "Did not pass the automated checks"}. Only text that passed can be exported.` };
  if (!version.tokenHeld) return { kind: "needs_token", reason: "The signed pass for this text is not held in this tab any more. Check the text again in the workspace." };
  if (review && isForCurrentVersion(review, version) && review.state === "rejected") return { kind: "rejected", reason: "The reviewer rejected this version." };
  if (!hasCurrentApproval(review, version)) {
    const pending = review && review.state === "changes_requested" && isForCurrentVersion(review, version);
    return { kind: "needs_approval", reason: pending ? "The reviewer asked for changes to this version." : "Waiting for a human reviewer to approve this exact version." };
  }
  return { kind: "ready" };
}
