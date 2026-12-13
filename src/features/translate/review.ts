/**
 * Human review of one message (alert + language + format), tied to the exact text version.
 *
 * The version is the server's text hash from the gate result. A decision records the hash it was
 * given for; when the text changes, the hash changes and the decision no longer applies. Export
 * needs BOTH a server pass with a signed token for the current text AND an approval of that same hash.
 *
 * There are no accounts: review state lives in this browser, and the people are sample data.
 */
export type ReviewStatus = "not_submitted" | "pending" | "approved" | "rejected" | "changes_requested";

export type ReviewEventKind = "submitted" | "assigned" | "note" | "approved" | "rejected" | "changes_requested";

export interface ReviewEvent {
  id: string;
  kind: ReviewEventKind;
  /** ISO time the person acted in this browser. */
  at: string;
  /** Sample member id (src/demo), or null. */
  actorId: string | null;
  /** The text version this event refers to. Null for a note written before any check. */
  versionHash: string | null;
  note?: string;
}

export interface ReviewState {
  status: ReviewStatus;
  /** The text hash the current status applies to. */
  versionHash: string | null;
  reviewerId: string | null;
  events: ReviewEvent[];
}

export const EMPTY_REVIEW: ReviewState = { status: "not_submitted", versionHash: null, reviewerId: null, events: [] };

export const NOTE_LIMIT = 500;

export type ReviewAction =
  | { type: "submit"; versionHash: string; reviewerId: string | null; actorId: string | null; at: string; note?: string }
  | { type: "assign"; reviewerId: string | null; actorId: string | null; at: string }
  | { type: "note"; note: string; versionHash: string | null; actorId: string | null; at: string }
  | { type: "decide"; decision: "approved" | "rejected" | "changes_requested"; versionHash: string; actorId: string | null; at: string; note?: string }
  | { type: "withdraw" };

const event = (state: ReviewState, e: Omit<ReviewEvent, "id">): ReviewEvent[] => [...state.events, { ...e, id: `e${state.events.length + 1}` }];
const clean = (note: string | undefined) => {
  const t = note?.trim().slice(0, NOTE_LIMIT);
  return t ? t : undefined;
};

export function reviewReducer(state: ReviewState, action: ReviewAction): ReviewState {
  switch (action.type) {
    case "submit":
      if (!action.versionHash) return state;
      return {
        status: "pending",
        versionHash: action.versionHash,
        reviewerId: action.reviewerId,
        events: event(state, { kind: "submitted", at: action.at, actorId: action.actorId, versionHash: action.versionHash, note: clean(action.note) }),
      };
    case "assign":
      if (action.reviewerId === state.reviewerId) return state;
      return { ...state, reviewerId: action.reviewerId, events: event(state, { kind: "assigned", at: action.at, actorId: action.actorId, versionHash: state.versionHash, note: action.reviewerId ?? undefined }) };
    case "note": {
      const note = clean(action.note);
      if (!note) return state;
      return { ...state, events: event(state, { kind: "note", at: action.at, actorId: action.actorId, versionHash: action.versionHash, note }) };
    }
    case "decide":
      // A decision only counts for the version that was submitted, while it is waiting for one.
      if (state.status !== "pending" || state.versionHash !== action.versionHash) return state;
      return { ...state, status: action.decision, events: event(state, { kind: action.decision, at: action.at, actorId: action.actorId, versionHash: action.versionHash, note: clean(action.note) }) };
    case "withdraw":
      return { ...state, status: "not_submitted", versionHash: null };
  }
}

export type ReviewView =
  /** Nothing submitted for this text. */
  | "not_submitted"
  /** A review exists, but for an older text version: it no longer applies. */
  | "stale"
  | "pending"
  | "approved"
  | "rejected"
  | "changes_requested";

/** What the review means for the text on screen right now (`currentHash` is null while unchecked or edited). */
export function reviewView(review: ReviewState, currentHash: string | null): ReviewView {
  if (review.status === "not_submitted") return "not_submitted";
  if (!currentHash || review.versionHash !== currentHash) return "stale";
  return review.status;
}

/** True only for an approval of exactly this text version. */
export function approvedFor(review: ReviewState, currentHash: string | null): boolean {
  return reviewView(review, currentHash) === "approved";
}

/** The note sent to the server with the export: the approval's note for this version, if any. */
export function approvalNote(review: ReviewState): string {
  const last = [...review.events].reverse().find((e) => e.kind === "approved" && e.versionHash === review.versionHash);
  return last?.note ?? "";
}
