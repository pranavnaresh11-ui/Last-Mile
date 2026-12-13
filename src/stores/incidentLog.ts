"use client";

import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import type { ComposeResult, ExportResult, Format, GateResult, GateStatus, Translator } from "@/contracts";

/**
 * The incident event log: what really happened in this browser session, per incident.
 *
 * Every screen appends to it. Server answers (impact, drafts, check results, exports) are recorded by the
 * API hooks in src/hooks/api.ts, so a screen gets traceability without extra wiring. Screens log their own
 * human actions (review decisions, notes, assignments) with `logIncidentEvent`.
 *
 * Honesty rules for this file:
 *  - An event is only written after the thing happened. Nothing here is seeded or invented.
 *  - Sample people may be named as actors (`actorId` from src/demo), but this file never imports src/demo.
 *  - Export tokens are never persisted. They live in memory and die with the tab.
 *  - Storage is sessionStorage: the log is a record of this session, not a server audit trail.
 */
export type IncidentEventKind =
  | "incident_opened"
  | "impact_computed"
  | "languages_identified"
  | "draft_created"
  | "verification_performed"
  | "message_edited"
  | "reviewer_assigned"
  | "review_requested"
  | "review_decision"
  | "approval_cleared"
  | "export_prepared"
  | "export_blocked"
  | "assignee_changed"
  | "escalation_changed"
  | "comment_added"
  | "note_added";

/** "server": records an answer from a Last Mile API route. "session": an action a person took in this browser. */
export type IncidentEventOrigin = "server" | "session";

export type EventDetail = Record<string, string | number | boolean | null>;

export interface IncidentEvent {
  id: string;
  incidentId: string;
  kind: IncidentEventKind;
  /** ISO time on this device's clock when the event was recorded. */
  at: string;
  origin: IncidentEventOrigin;
  languageCode?: string;
  format?: Format;
  /** sha256 of the exact text the event is about (from the server's gate result). */
  textHash?: string;
  gateStatus?: GateStatus;
  /** A sample person (src/demo member id) the action was taken as. Rendered with a DEMO DATA label. */
  actorId?: string;
  /** Free text written by the person (note, comment, review note). */
  note?: string;
  detail?: EventDetail;
  /** Events with the same key are recorded once (e.g. the same precomputed draft loaded twice). */
  key?: string;
}

export type NewIncidentEvent = Omit<IncidentEvent, "id" | "at"> & { at?: string };

/** The latest checked version of one message (language + format) in an incident. The token is kept apart, in memory. */
export interface MessageSnapshot {
  incidentId: string;
  languageCode: string;
  format: Format;
  /** The server's gate result with the token removed. */
  gate: Omit<GateResult, "token">;
  /** True when the server signed a token for this exact text. Whether one is still held is `tokens[key]`. */
  tokenIssued: boolean;
  via: "compose" | "verify";
  translator: Translator | null;
  attempts: number | null;
  note: string | null;
  dropped: string[];
  receivedAt: string;
}

export const MAX_EVENTS = 600;

export function messageKey(languageCode: string, format: Format): string {
  return `${languageCode}|${format}`;
}

export function snapshotKey(incidentId: string, languageCode: string, format: Format): string {
  return `${incidentId}|${messageKey(languageCode, format)}`;
}

/** Fixture answers (all-zero hash, "STUB:" text, stub model ids) are not real gate runs and are never logged. */
export function isPlaceholderResult(g: Pick<GateResult, "textHash" | "candidateText" | "modelIds">): boolean {
  if (/^0+$/.test(g.textHash) || g.candidateText.startsWith("STUB:")) return true;
  return Object.values(g.modelIds).some((m) => typeof m === "string" && /^stub[-_]/i.test(m));
}

/** Check counts for an event row. A skipped model check that should have run is "could not run", never a pass. */
export function checkCounts(checks: GateResult["checks"]): { passed: number; failed: number; warned: number; couldNotRun: number } {
  let passed = 0, failed = 0, warned = 0, couldNotRun = 0;
  for (const c of checks) {
    if (c.status === "pass") passed += 1;
    else if (c.status === "fail") failed += 1;
    else if (c.status === "warn") warned += 1;
    else if (/could not run|unavailable|budget reached|rate-limit|HTTP 429/i.test(c.reason) || (c.layer === "model" && !/not requested/i.test(c.reason))) couldNotRun += 1;
  }
  return { passed, failed, warned, couldNotRun };
}

interface IncidentLogState {
  events: IncidentEvent[];
  snapshots: Record<string, MessageSnapshot>;
  /** In memory only: the server-signed token for a snapshot's exact text. */
  tokens: Record<string, { token: string; textHash: string }>;
  /** In memory only: export bodies prepared in this page load, by event id. */
  exportBodies: Record<string, { body: string; record: ExportResult["record"] }>;
  append: (event: NewIncidentEvent) => IncidentEvent | null;
  recordGate: (gate: GateResult, meta: { via: "compose" | "verify"; compose?: ComposeResult }) => void;
  recordExport: (input: { candidateText: string; channel: Format }, result: ExportResult) => void;
  clearIncident: (incidentId: string) => void;
}

const memoryStorage: StateStorage = { getItem: () => null, setItem: () => undefined, removeItem: () => undefined };

let counter = 0;
function newId(at: string): string {
  counter += 1;
  return `${Date.parse(at).toString(36)}-${counter.toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export const useIncidentLog = create<IncidentLogState>()(
  persist(
    (set, get) => ({
      events: [],
      snapshots: {},
      tokens: {},
      exportBodies: {},

      append: (input) => {
        if (input.key && get().events.some((e) => e.key === input.key)) return null;
        const at = input.at ?? new Date().toISOString();
        const event: IncidentEvent = { ...input, at, id: newId(at) };
        set((s) => ({ events: [...s.events, event].slice(-MAX_EVENTS) }));
        return event;
      },

      recordGate: (gate, meta) => {
        if (!gate.alertId || isPlaceholderResult(gate)) return;
        const incidentId = gate.alertId;
        const key = snapshotKey(incidentId, gate.languageCode, gate.format);
        const previous = get().snapshots[key];
        const { token, ...rest } = gate;
        const compose = meta.compose;
        const snapshot: MessageSnapshot = {
          incidentId,
          languageCode: gate.languageCode,
          format: gate.format,
          gate: rest,
          tokenIssued: Boolean(token),
          via: meta.via,
          translator: compose?.translator ?? previous?.translator ?? null,
          attempts: compose ? compose.attempts.length : null,
          note: compose?.note ?? null,
          dropped: compose?.trimReport?.dropped ?? [],
          receivedAt: new Date().toISOString(),
        };
        set((s) => {
          const tokens = { ...s.tokens };
          // A new result replaces the old token. No token for this text means no token at all.
          if (token) tokens[key] = { token, textHash: gate.textHash };
          else delete tokens[key];
          return { snapshots: { ...s.snapshots, [key]: snapshot }, tokens };
        });

        const base = { incidentId, origin: "server" as const, languageCode: gate.languageCode, format: gate.format, textHash: gate.textHash };
        const versionKey = `${key}|${gate.textHash}`;
        if (meta.via === "compose") {
          get().append({
            ...base,
            kind: "draft_created",
            key: `draft|${versionKey}`,
            detail: {
              translator: compose?.translator ?? null,
              attempts: compose ? compose.attempts.length : null,
              precomputed: gate.precomputed,
              generator: gate.modelIds.generator,
              characters: gate.charCount.graphemes,
            },
          });
        } else if (previous && previous.gate.textHash !== gate.textHash) {
          get().append({
            ...base,
            kind: "message_edited",
            key: `edit|${key}|${previous.gate.textHash}|${gate.textHash}`,
            detail: { previousHash: previous.gate.textHash, newHash: gate.textHash, characters: gate.charCount.graphemes },
          });
        }
        const counts = checkCounts(gate.checks);
        get().append({
          ...base,
          kind: "verification_performed",
          gateStatus: gate.status,
          key: `verify|${versionKey}|${gate.checkedAt}`,
          detail: {
            ...counts,
            tokenIssued: Boolean(token),
            checkedAt: gate.checkedAt,
            precomputed: gate.precomputed,
            cached: gate.cached,
            verifier: gate.modelIds.verifier,
            firstFailure: gate.checks.find((c) => c.status === "fail")?.label ?? null,
          },
        });
      },

      recordExport: (input, result) => {
        const incidentId = result.record?.alertId ?? result.currency.alertId;
        if (!incidentId) return;
        // The export request carries no language: find the checked version with this exact text.
        const match = Object.values(get().snapshots).find(
          (s) => s.incidentId === incidentId && s.format === input.channel && s.gate.candidateText === input.candidateText,
        );
        const languageCode = result.record?.languageCode ?? match?.languageCode;
        const textHash = result.record?.textHash ?? match?.gate.textHash;
        const ready = result.ok && result.record !== null && !/^0+$/.test(result.record.textHash);
        const event = get().append({
          incidentId,
          origin: "server",
          kind: ready ? "export_prepared" : "export_blocked",
          languageCode,
          format: input.channel,
          textHash,
          detail: {
            alertStatus: result.currency.status,
            reason: ready ? null : (result.blockedReason ?? result.currency.reason),
            reviewerDecision: result.record?.reviewer.decision ?? null,
            exportedAt: result.record?.exportedAt ?? null,
            bytes: ready ? result.body.length : null,
          },
        });
        if (event && ready) set((s) => ({ exportBodies: { ...s.exportBodies, [event.id]: { body: result.body, record: result.record } } }));
      },

      clearIncident: (incidentId) =>
        set((s) => ({
          events: s.events.filter((e) => e.incidentId !== incidentId),
          snapshots: Object.fromEntries(Object.entries(s.snapshots).filter(([, v]) => v.incidentId !== incidentId)),
          tokens: Object.fromEntries(Object.entries(s.tokens).filter(([k]) => !k.startsWith(`${incidentId}|`))),
        })),
    }),
    {
      name: "last-mile-incident-log",
      version: 1,
      storage: createJSONStorage(() => (typeof window === "undefined" ? memoryStorage : window.sessionStorage)),
      partialize: (s) => ({ events: s.events, snapshots: s.snapshots }),
      // Rehydrate after mount (see ensureIncidentLogHydrated) so server and first client render match.
      skipHydration: true,
    },
  ),
);

/** Loads this session's saved log once. Safe to call from anywhere, any number of times. */
export function ensureIncidentLogHydrated(): void {
  if (typeof window === "undefined") return;
  if (!useIncidentLog.persist.hasHydrated()) void useIncidentLog.persist.rehydrate();
}

/** Append one event for an incident. Returns null when an event with the same `key` is already recorded. */
export function logIncidentEvent(event: NewIncidentEvent): IncidentEvent | null {
  ensureIncidentLogHydrated();
  return useIncidentLog.getState().append(event);
}

/** Record a /api/compose answer: the draft and its check result. Ignores answers with no alert (Preparedness). */
export function recordComposeResult(result: ComposeResult): void {
  ensureIncidentLogHydrated();
  useIncidentLog.getState().recordGate(result.final, { via: "compose", compose: result });
}

/** Record a /api/verify answer for edited or pasted text. */
export function recordVerifyResult(result: GateResult): void {
  ensureIncidentLogHydrated();
  useIncidentLog.getState().recordGate(result, { via: "verify" });
}

/** Record a /api/export answer, whether the server prepared the export or blocked it. */
export function recordExportResult(input: { candidateText: string; channel: Format }, result: ExportResult): void {
  ensureIncidentLogHydrated();
  useIncidentLog.getState().recordExport(input, result);
}

export function eventsFor(events: IncidentEvent[], incidentId: string): IncidentEvent[] {
  return events.filter((e) => e.incidentId === incidentId);
}

export function snapshotsFor(snapshots: Record<string, MessageSnapshot>, incidentId: string): MessageSnapshot[] {
  return Object.values(snapshots).filter((s) => s.incidentId === incidentId);
}
