"use client";

import { create } from "zustand";
import type { CheckResult, Format, GateStatus } from "@/contracts";

export type TimelineEventKind =
  | "impact"
  | "compose"
  | "verify"
  | "edit_closed_export"
  | "export_ok"
  | "export_blocked";

export type TimelineTone = "pass" | "fail" | "warn" | "neutral";

export interface TimelineEvent {
  id: string;
  alertId: string;
  at: string;
  kind: TimelineEventKind;
  tone: TimelineTone;
  title: string;
  detail: string;
  dedupeKey?: string;
}

export interface CheckTally {
  passed: number;
  failed: number;
  warned: number;
  couldNotRun: number;
}

export function tallyChecks(checks: readonly CheckResult[]): CheckTally {
  let passed = 0;
  let failed = 0;
  let warned = 0;
  let couldNotRun = 0;
  for (const c of checks) {
    if (c.status === "pass") passed += 1;
    else if (c.status === "fail") failed += 1;
    else if (c.status === "warn") warned += 1;
    else couldNotRun += 1;
  }
  return { passed, failed, warned, couldNotRun };
}

export function formatTally(checks: readonly CheckResult[]): string {
  const t = tallyChecks(checks);
  const parts = [`${t.passed} passed`, `${t.failed} failed`];
  if (t.warned > 0) parts.push(`${t.warned} warn`);
  if (t.couldNotRun > 0) parts.push(`${t.couldNotRun} skipped/could not run`);
  return parts.join(", ");
}

export function toneForGateStatus(status: GateStatus): TimelineTone {
  if (status === "passed_automated") return "pass";
  if (status === "failed") return "fail";
  return "warn";
}

export function labelForGateStatus(status: GateStatus): string {
  if (status === "passed_automated") return "Passed automated checks";
  if (status === "failed") return "Failed: export blocked";
  return "Needs human review";
}

export function formatSummaryLabel(languageCode: string, format: Format): string {
  return `${languageCode.toUpperCase()} · ${format}`;
}

const MAX_EVENTS_PER_ALERT = 100;
let seq = 0;

export type NewTimelineEvent = Omit<TimelineEvent, "id" | "at"> & { at?: string };

interface TimelineState {
  byAlert: Record<string, TimelineEvent[]>;
  record: (event: NewTimelineEvent) => void;
  clear: (alertId: string) => void;
  clearAll: () => void;
}

export const useTimelineStore = create<TimelineState>((set) => ({
  byAlert: {},
  record: (event) =>
    set((state) => {
      const existing = state.byAlert[event.alertId] ?? [];
      if (event.dedupeKey && existing.some((e) => e.dedupeKey === event.dedupeKey)) {
        return state;
      }
      seq += 1;
      const entry: TimelineEvent = {
        ...event,
        id: `tl-${seq}`,
        at: event.at ?? new Date().toISOString(),
      };
      const next = [...existing, entry].slice(-MAX_EVENTS_PER_ALERT);
      return { byAlert: { ...state.byAlert, [event.alertId]: next } };
    }),
  clear: (alertId) =>
    set((state) => {
      const next = { ...state.byAlert };
      delete next[alertId];
      return { byAlert: next };
    }),
  clearAll: () => set({ byAlert: {} }),
}));
