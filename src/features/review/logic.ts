import { z } from "zod";
import {
  CheckResultSchema,
  FormatSchema,
  GateStatusSchema,
  VerificationRecordSchema,
  type Format,
  type GateResult,
  type VerificationRecord,
} from "@/contracts";
import { hashText } from "@/core/gate/status";

/**
 * Multi-agency review (planned item, built browser-only). A review file carries one checked text, the
 * server's check rows as they were returned, comments per row, and a trail of review and approval actions.
 * Agencies pass the file around. There are no accounts: names, roles and agencies are self-declared.
 * Nothing here can open export: export still needs the server's signed pass.
 */

export const REVIEW_KEY_PREFIX = "lastmile.review.v1:";
export const IDENTITY_KEY = "lastmile.reviewer.v1";
export const COMMENT_MAX = 1000;
export const NO_ACCOUNTS_LABEL = "No accounts or server: share the review file.";
export const GATE_FIRST_LABEL = "Approval here never overrides the checks. Export still needs a server pass for this exact text.";

export const RoleSchema = z.enum(["drafter", "reviewer", "approver"]);
export type Role = z.infer<typeof RoleSchema>;

export const ROLE_LABEL: Record<Role, string> = { drafter: "Drafter", reviewer: "Reviewer", approver: "Approver" };

export const ParticipantSchema = z.object({
  name: z.string().trim().min(1).max(80),
  role: RoleSchema,
  agency: z.string().trim().max(120),
});
export type Participant = z.infer<typeof ParticipantSchema>;

export const ActionSchema = z.enum(["submitted", "reviewed", "changes_requested", "approved", "rejected"]);
export type Action = z.infer<typeof ActionSchema>;

export const ACTION_LABEL: Record<Action, string> = {
  submitted: "Submitted for review",
  reviewed: "Reviewed, no changes needed",
  changes_requested: "Changes requested",
  approved: "Approved for relay",
  rejected: "Rejected",
};

/** What each self-declared role may record. Roles are not verified; this keeps the trail readable. */
export const ROLE_ACTIONS: Record<Role, Action[]> = {
  drafter: ["submitted"],
  reviewer: ["reviewed", "changes_requested"],
  approver: ["approved", "rejected"],
};

export const CommentSchema = z.object({
  id: z.string().min(1).max(100),
  /** The check row this comment is about, or null for the text as a whole. */
  checkId: z.string().max(60).nullable(),
  author: ParticipantSchema,
  body: z.string().trim().min(1).max(COMMENT_MAX),
  at: z.string().min(1),
  /** The text the comment was written about. */
  textHash: z.string(),
});
export type ReviewComment = z.infer<typeof CommentSchema>;

export const TrailEntrySchema = z.object({
  id: z.string().min(1).max(100),
  author: ParticipantSchema,
  action: ActionSchema,
  note: z.string().max(COMMENT_MAX),
  at: z.string().min(1),
  textHash: z.string(),
});
export type TrailEntry = z.infer<typeof TrailEntrySchema>;

export const ReviewSubjectSchema = z.object({
  alertId: z.string().nullable(),
  languageCode: z.string().min(1),
  format: FormatSchema,
  text: z.string().min(1).max(2000),
  textHash: z.string(),
  gateStatus: GateStatusSchema,
  checkedAt: z.string(),
  precomputed: z.boolean(),
  modelIds: z.object({ generator: z.string().nullable(), verifier: z.string().nullable(), extractor: z.string().nullable() }),
  checks: z.array(CheckResultSchema.omit({ detail: true })),
});
export type ReviewSubject = z.infer<typeof ReviewSubjectSchema>;

export const ReviewFileSchema = z.object({
  kind: z.literal("lastmile-review"),
  version: z.literal(1),
  createdAt: z.string(),
  updatedAt: z.string(),
  note: z.string().optional(),
  subject: ReviewSubjectSchema,
  comments: z.array(CommentSchema).max(2000),
  trail: z.array(TrailEntrySchema).max(2000),
  /** The server's verification record from a real export of this text, if one was made. */
  exportRecord: VerificationRecordSchema.nullable(),
});
export type ReviewFile = z.infer<typeof ReviewFileSchema>;

export const REVIEW_FILE_NOTE =
  "Last Mile review file. Names, roles and agencies are self-declared; the file is not signed. Approvals never override the automated checks: export still needs a server pass.";

export function reviewKey(alertId: string, languageCode: string, format: Format): string {
  return `${REVIEW_KEY_PREFIX}${alertId}|${languageCode}|${format}`;
}

export function subjectFromGate(gate: GateResult): ReviewSubject {
  return {
    alertId: gate.alertId,
    languageCode: gate.languageCode,
    format: gate.format,
    text: gate.candidateText,
    textHash: gate.textHash,
    gateStatus: gate.status,
    checkedAt: gate.checkedAt,
    precomputed: gate.precomputed,
    modelIds: gate.modelIds,
    checks: gate.checks.map(({ id, layer, status, label, reason }) => ({ id, layer, status, label, reason })),
  };
}

export function newReview(subject: ReviewSubject, now: string): ReviewFile {
  return { kind: "lastmile-review", version: 1, createdAt: now, updatedAt: now, note: REVIEW_FILE_NOTE, subject, comments: [], trail: [], exportRecord: null };
}

/**
 * Point a stored review at the latest server result. Earlier comments and trail entries stay, each tied to
 * the text it was written about. An export record for other text is dropped.
 */
export function withSubject(file: ReviewFile, subject: ReviewSubject, now: string): ReviewFile {
  if (file.subject.textHash === subject.textHash && file.subject.checkedAt === subject.checkedAt) return file;
  const exportRecord = file.exportRecord && file.exportRecord.textHash === subject.textHash ? file.exportRecord : null;
  return { ...file, subject, exportRecord, updatedAt: now };
}

export function parseStoredReview(raw: unknown): ReviewFile | null {
  const r = ReviewFileSchema.safeParse(raw);
  return r.success ? r.data : null;
}

export type ReviewImport = { ok: true; file: ReviewFile } | { ok: false; error: string };

export function parseReviewFile(text: string): ReviewImport {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, error: "This file is not valid JSON." };
  }
  const r = ReviewFileSchema.safeParse(json);
  if (!r.success) {
    const where = r.error.issues[0]?.path.join(".") || "file";
    return { ok: false, error: `This is not a Last Mile review file (problem at "${where}"). Nothing was loaded.` };
  }
  return { ok: true, file: r.data };
}

let counter = 0;
export function makeId(now: string): string {
  counter = (counter + 1) % 1_000_000;
  const rand = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10);
  return `${Date.parse(now) || 0}-${counter}-${rand}`;
}

export type EditResult = { ok: true; file: ReviewFile } | { ok: false; error: string };

export function addComment(file: ReviewFile, author: Participant, checkId: string | null, body: string, now: string, id = makeId(now)): EditResult {
  const who = ParticipantSchema.safeParse(author);
  if (!who.success) return { ok: false, error: "Enter your name and role first." };
  const text = body.trim();
  if (!text) return { ok: false, error: "Write a comment first." };
  if (text.length > COMMENT_MAX) return { ok: false, error: `Comments are limited to ${COMMENT_MAX} characters.` };
  if (checkId !== null && !file.subject.checks.some((c) => c.id === checkId)) return { ok: false, error: "That check row is not in this review." };
  const comment: ReviewComment = { id, checkId, author: who.data, body: text, at: now, textHash: file.subject.textHash };
  return { ok: true, file: { ...file, comments: [...file.comments, comment], updatedAt: now } };
}

export function addTrailEntry(file: ReviewFile, author: Participant, action: Action, note: string, now: string, id = makeId(now)): EditResult {
  const who = ParticipantSchema.safeParse(author);
  if (!who.success) return { ok: false, error: "Enter your name and role first." };
  if (!ROLE_ACTIONS[who.data.role].includes(action)) {
    return { ok: false, error: `A ${ROLE_LABEL[who.data.role].toLowerCase()} cannot record "${ACTION_LABEL[action]}".` };
  }
  if (note.length > COMMENT_MAX) return { ok: false, error: `Notes are limited to ${COMMENT_MAX} characters.` };
  if ((action === "changes_requested" || action === "rejected") && !note.trim()) return { ok: false, error: "Say what needs to change." };
  const entry: TrailEntry = { id, author: who.data, action, note: note.trim(), at: now, textHash: file.subject.textHash };
  return { ok: true, file: { ...file, trail: [...file.trail, entry], updatedAt: now } };
}

/** Attach the server's verification record, only if it is for this exact text and format. */
export function attachRecord(file: ReviewFile, record: VerificationRecord, now: string): EditResult {
  if (record.textHash !== file.subject.textHash) return { ok: false, error: "This export record is for different text." };
  if (record.channel !== file.subject.format) return { ok: false, error: "This export record is for a different format." };
  if (file.exportRecord && file.exportRecord.exportedAt === record.exportedAt) return { ok: true, file };
  return { ok: true, file: { ...file, exportRecord: record, updatedAt: now } };
}

/**
 * Merge another agency's copy of the same review: comments and trail are unioned by id, in time order.
 * Refused when the files are about different text.
 */
export function mergeReviews(local: ReviewFile, incoming: ReviewFile, now: string): EditResult {
  if (local.subject.textHash !== incoming.subject.textHash) {
    return { ok: false, error: "This review file is about different text (its hash does not match). Open it on the Review page instead." };
  }
  const byTime = <T extends { id: string; at: string }>(a: T[], b: T[]) => {
    const m = new Map(a.map((x) => [x.id, x]));
    for (const x of b) if (!m.has(x.id)) m.set(x.id, x);
    return [...m.values()].sort((x, y) => Date.parse(x.at) - Date.parse(y.at));
  };
  const newer = Date.parse(incoming.subject.checkedAt) > Date.parse(local.subject.checkedAt) ? incoming.subject : local.subject;
  return {
    ok: true,
    file: {
      ...local,
      subject: newer,
      comments: byTime(local.comments, incoming.comments),
      trail: byTime(local.trail, incoming.trail),
      exportRecord: local.exportRecord ?? incoming.exportRecord,
      updatedAt: now,
    },
  };
}

export type ReviewSummary =
  | { state: "none"; text: string }
  | { state: "approved" | "rejected" | "changes_requested" | "in_review"; text: string; by: Participant; at: string };

/** The latest decision on the current text only. Entries about earlier text never count. */
export function reviewSummary(file: ReviewFile): ReviewSummary {
  const current = file.trail.filter((t) => t.textHash === file.subject.textHash);
  const last = current.at(-1);
  if (!last) return { state: "none", text: "No review actions on this text yet." };
  const who = `${last.author.name}${last.author.agency ? ` (${last.author.agency})` : ""}`;
  switch (last.action) {
    case "approved":
      return { state: "approved", text: `Approved for relay by ${who}`, by: last.author, at: last.at };
    case "rejected":
      return { state: "rejected", text: `Rejected by ${who}`, by: last.author, at: last.at };
    case "changes_requested":
      return { state: "changes_requested", text: `Changes requested by ${who}`, by: last.author, at: last.at };
    default:
      return { state: "in_review", text: `${ACTION_LABEL[last.action]} by ${who}`, by: last.author, at: last.at };
  }
}

/** Does the text in the file still match the hash the server recorded for it? (Detects hand edits.) */
export function textMatchesHash(subject: Pick<ReviewSubject, "text" | "textHash">): boolean {
  return hashText(subject.text) === subject.textHash;
}

export function commentsFor(file: ReviewFile, checkId: string | null): ReviewComment[] {
  return file.comments.filter((c) => c.checkId === checkId);
}

export function reviewFilename(subject: Pick<ReviewSubject, "alertId" | "languageCode" | "format">): string {
  const id = (subject.alertId ?? "text").replace(/[^A-Za-z0-9.-]+/g, "_");
  return `lastmile-review-${id}-${subject.languageCode}-${subject.format}.json`;
}
