"use client";

import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import type { Format } from "@/contracts";
import { DEMO_ACTIVITY, DEMO_CURRENT_USER_ID, DEMO_REVIEW_ASSIGNMENTS } from "@/demo";
import {
  assignReviewer,
  decide,
  emptyReview,
  reconcileWithVersion,
  requestReview,
  type DecisionOutcome,
  type ReviewDecision,
  type ReviewRecord,
  type VersionFacts,
} from "@/features/incident/review";
import { logIncidentEvent, messageKey } from "./incidentLog";

/**
 * Collaboration state for an incident workspace: who is on it, who reviews what, notes, escalation.
 *
 * There are no accounts and no server for this yet, so it lives in this browser tab (sessionStorage) and the
 * people are SAMPLE data from src/demo (always shown with a DEMO DATA label). What a person does here is
 * real: every action is appended to the incident event log with the exact text version it was about.
 */
export type EscalationLevel = "routine" | "elevated" | "escalated";

export interface WorkspaceNote {
  id: string;
  /** "comment": visible to the team. "note": internal note. "revision": a change request on a message. */
  kind: "comment" | "note" | "revision";
  authorId: string;
  body: string;
  at: string;
  /** `${languageCode}|${format}` when the note is about one message. */
  messageKey?: string;
  textHash?: string;
}

export interface IncidentWorkspace {
  assigneeIds: string[];
  escalation: { level: EscalationLevel; note: string; at: string | null; byId: string | null };
  reviews: Record<string, ReviewRecord>;
  notes: WorkspaceNote[];
  /** True when the starting team and review assignments came from the sample workflow (src/demo). */
  seededFromSample: boolean;
}

/** The starting workspace. Only the incident the sample data points at (the Ida replay) gets sample assignments. */
export function initialWorkspace(incidentId: string): IncidentWorkspace {
  const sampleReviews = DEMO_REVIEW_ASSIGNMENTS.filter((r) => r.incidentId === incidentId);
  const sampleActors = DEMO_ACTIVITY.filter((a) => a.incidentId === incidentId).map((a) => a.actorId);
  const assigneeIds = [...new Set([...sampleActors, ...sampleReviews.flatMap((r) => [r.requestedById, r.reviewerId])].filter((x): x is string => Boolean(x)))];
  const reviews: Record<string, ReviewRecord> = {};
  for (const r of sampleReviews) {
    const format = r.format as Format;
    reviews[messageKey(r.languageCode, format)] = {
      ...emptyReview(r.languageCode, format),
      reviewerId: r.reviewerId,
      requestedById: r.requestedById,
      state: "pending", // sample assignments never start decided
      note: r.note ?? "",
      seeded: true,
    };
  }
  return {
    assigneeIds,
    escalation: { level: "routine", note: "", at: null, byId: null },
    reviews,
    notes: [],
    seededFromSample: sampleReviews.length > 0 || assigneeIds.length > 0,
  };
}

interface WorkspaceState {
  workspaces: Record<string, IncidentWorkspace>;
  ensure: (incidentId: string) => void;
  toggleAssignee: (incidentId: string, memberId: string) => void;
  setEscalation: (incidentId: string, level: EscalationLevel, note: string) => void;
  assignReviewer: (incidentId: string, languageCode: string, format: Format, reviewerId: string | null) => void;
  requestReview: (incidentId: string, languageCode: string, format: Format, version: VersionFacts, note: string) => void;
  decide: (incidentId: string, languageCode: string, format: Format, version: VersionFacts, decision: ReviewDecision, note: string) => DecisionOutcome;
  /** Clears decisions made for an older text version (see review.ts rule 3). */
  reconcile: (incidentId: string, versions: Record<string, VersionFacts>) => void;
  addNote: (incidentId: string, note: Omit<WorkspaceNote, "id" | "at" | "authorId"> & { authorId?: string }) => void;
  reset: (incidentId: string) => void;
}

const memoryStorage: StateStorage = { getItem: () => null, setItem: () => undefined, removeItem: () => undefined };
const now = () => new Date().toISOString();
let noteCounter = 0;

export const useIncidentWorkspace = create<WorkspaceState>()(
  persist(
    (set, get) => {
      const update = (incidentId: string, fn: (w: IncidentWorkspace) => IncidentWorkspace) =>
        set((s) => {
          const current = s.workspaces[incidentId] ?? initialWorkspace(incidentId);
          const next = fn(current);
          return next === current && s.workspaces[incidentId] ? s : { workspaces: { ...s.workspaces, [incidentId]: next } };
        });
      const reviewOf = (incidentId: string, languageCode: string, format: Format): ReviewRecord =>
        (get().workspaces[incidentId] ?? initialWorkspace(incidentId)).reviews[messageKey(languageCode, format)] ?? emptyReview(languageCode, format);

      return {
        workspaces: {},

        ensure: (incidentId) => {
          if (!get().workspaces[incidentId]) update(incidentId, (w) => w);
        },

        toggleAssignee: (incidentId, memberId) => {
          const had = (get().workspaces[incidentId] ?? initialWorkspace(incidentId)).assigneeIds.includes(memberId);
          update(incidentId, (w) => ({ ...w, assigneeIds: had ? w.assigneeIds.filter((id) => id !== memberId) : [...w.assigneeIds, memberId] }));
          logIncidentEvent({ incidentId, kind: "assignee_changed", origin: "session", actorId: DEMO_CURRENT_USER_ID, detail: { memberId, change: had ? "removed" : "added" } });
        },

        setEscalation: (incidentId, level, note) => {
          const before = (get().workspaces[incidentId] ?? initialWorkspace(incidentId)).escalation.level;
          const at = now();
          update(incidentId, (w) => ({ ...w, escalation: { level, note: note.trim(), at, byId: DEMO_CURRENT_USER_ID } }));
          logIncidentEvent({ incidentId, kind: "escalation_changed", origin: "session", actorId: DEMO_CURRENT_USER_ID, note: note.trim() || undefined, detail: { from: before, to: level }, at });
        },

        assignReviewer: (incidentId, languageCode, format, reviewerId) => {
          const at = now();
          const next = assignReviewer(reviewOf(incidentId, languageCode, format), reviewerId, DEMO_CURRENT_USER_ID, at);
          update(incidentId, (w) => ({ ...w, reviews: { ...w.reviews, [messageKey(languageCode, format)]: next } }));
          logIncidentEvent({ incidentId, kind: "reviewer_assigned", origin: "session", languageCode, format, textHash: next.textHash ?? undefined, actorId: DEMO_CURRENT_USER_ID, detail: { reviewerId }, at });
        },

        requestReview: (incidentId, languageCode, format, version, note) => {
          const at = now();
          const next = requestReview(reviewOf(incidentId, languageCode, format), version, DEMO_CURRENT_USER_ID, note, at);
          update(incidentId, (w) => ({ ...w, reviews: { ...w.reviews, [messageKey(languageCode, format)]: next } }));
          logIncidentEvent({ incidentId, kind: "review_requested", origin: "session", languageCode, format, textHash: version.textHash ?? undefined, actorId: DEMO_CURRENT_USER_ID, note: note.trim() || undefined, detail: { reviewerId: next.reviewerId }, at });
        },

        decide: (incidentId, languageCode, format, version, decision, note) => {
          const at = now();
          const outcome = decide(reviewOf(incidentId, languageCode, format), version, decision, note, at);
          if (!outcome.ok) return outcome;
          const key = messageKey(languageCode, format);
          update(incidentId, (w) => {
            const notes =
              decision === "changes_requested" && outcome.review.reviewerId
                ? [...w.notes, { id: `rev-${Date.parse(at).toString(36)}-${(noteCounter += 1)}`, kind: "revision" as const, authorId: outcome.review.reviewerId, body: note.trim(), at, messageKey: key, textHash: version.textHash ?? undefined }]
                : w.notes;
            return { ...w, reviews: { ...w.reviews, [key]: outcome.review }, notes };
          });
          logIncidentEvent({
            incidentId,
            kind: "review_decision",
            origin: "session",
            languageCode,
            format,
            textHash: version.textHash ?? undefined,
            actorId: outcome.review.reviewerId ?? undefined,
            note: note.trim() || undefined,
            detail: { decision },
            at,
          });
          return outcome;
        },

        reconcile: (incidentId, versions) => {
          const at = now();
          const cleared: ReviewRecord[] = [];
          update(incidentId, (w) => {
            let changed = false;
            const reviews: Record<string, ReviewRecord> = {};
            for (const [key, review] of Object.entries(w.reviews)) {
              const version = versions[key];
              const next = version ? reconcileWithVersion(review, version, at) : review;
              if (next !== review) {
                changed = true;
                if (next.history.length > review.history.length) cleared.push(review);
              }
              reviews[key] = next;
            }
            return changed ? { ...w, reviews } : w;
          });
          for (const r of cleared) {
            logIncidentEvent({
              incidentId,
              kind: "approval_cleared",
              origin: "session",
              languageCode: r.languageCode,
              format: r.format,
              textHash: r.textHash ?? undefined,
              key: `cleared|${incidentId}|${messageKey(r.languageCode, r.format)}|${r.textHash}`,
              detail: { previousDecision: r.state, newHash: versions[messageKey(r.languageCode, r.format)]?.textHash ?? null },
              at,
            });
          }
        },

        addNote: (incidentId, note) => {
          const body = note.body.trim();
          if (!body) return;
          const at = now();
          const authorId = note.authorId ?? DEMO_CURRENT_USER_ID;
          update(incidentId, (w) => ({ ...w, notes: [...w.notes, { ...note, body, authorId, at, id: `n-${Date.parse(at).toString(36)}-${(noteCounter += 1)}` }] }));
          const [languageCode, format] = note.messageKey ? (note.messageKey.split("|") as [string, Format]) : [undefined, undefined];
          logIncidentEvent({ incidentId, kind: note.kind === "note" ? "note_added" : "comment_added", origin: "session", actorId: authorId, note: body, languageCode, format, textHash: note.textHash, at });
        },

        reset: (incidentId) => set((s) => ({ workspaces: { ...s.workspaces, [incidentId]: initialWorkspace(incidentId) } })),
      };
    },
    {
      name: "last-mile-incident-workspace",
      version: 1,
      storage: createJSONStorage(() => (typeof window === "undefined" ? memoryStorage : window.sessionStorage)),
      skipHydration: true,
    },
  ),
);

export function ensureWorkspaceHydrated(): void {
  if (typeof window === "undefined") return;
  if (!useIncidentWorkspace.persist.hasHydrated()) void useIncidentWorkspace.persist.rehydrate();
}
