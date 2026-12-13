"use client";

import { useQueries } from "@tanstack/react-query";
import { useEffect, useMemo } from "react";
import type { Format } from "@/contracts";
import { demoOrg } from "@/demo";
import { api } from "@/lib/client/api";
import { useShellStore } from "@/stores/shell";
import { assignmentsFor, gateSummary, rosterFor, type GateSummary, type LocalAssignment } from "./logic";
import { orgPreferences, useOrgStore } from "./store";

/** Reads the saved local changes after mount (the store skips hydration so server and client HTML match). */
export function useOrgHydration(): boolean {
  useEffect(() => {
    void useOrgStore.persist.rehydrate();
  }, []);
  return useOrgStore((s) => s.hydrated);
}

/** The organization chosen in the sidebar switcher, with its roster, assignments and preferences. */
export function useOrg() {
  const orgId = useShellStore((s) => s.orgId);
  const roleOverrides = useOrgStore((s) => s.roleOverrides);
  const addedMembers = useOrgStore((s) => s.addedMembers);
  const removedMemberIds = useOrgStore((s) => s.removedMemberIds);
  const reviewerOverrides = useOrgStore((s) => s.reviewerOverrides);
  const addedAssignments = useOrgStore((s) => s.addedAssignments);
  const removedAssignmentIds = useOrgStore((s) => s.removedAssignmentIds);
  const preferences = useOrgStore((s) => s.preferences);
  return useMemo(() => {
    const rosterData = { roleOverrides, addedMembers, removedMemberIds };
    return {
      org: demoOrg(orgId),
      rosterData,
      roster: rosterFor(orgId, rosterData),
      assignments: assignmentsFor(orgId, { reviewerOverrides, addedAssignments, removedAssignmentIds }),
      preferences: orgPreferences(preferences, orgId),
    };
  }, [orgId, roleOverrides, addedMembers, removedMemberIds, reviewerOverrides, addedAssignments, removedAssignmentIds, preferences]);
}

export type DraftGate =
  | { state: "loading" }
  | { state: "ready"; gate: GateSummary }
  | { state: "error"; message: string };

export const draftKey = (a: Pick<LocalAssignment, "incidentId" | "languageCode" | "format">): string => `${a.incidentId}|${a.languageCode}|${a.format}`;

/**
 * The REAL automated-check result for each assigned draft, read from /api/compose (the replay's saved
 * drafts: the server re-runs the rule checks and re-signs the token on every call). Nothing here comes
 * from sample data. A failed request is an error state, never a pass.
 */
export function useDraftGates(assignments: LocalAssignment[]): Record<string, DraftGate> {
  const unique = useMemo(() => {
    const seen = new Map<string, LocalAssignment>();
    for (const a of assignments) if (!seen.has(draftKey(a))) seen.set(draftKey(a), a);
    return [...seen.values()];
  }, [assignments]);
  const results = useQueries({
    queries: unique.map((a) => ({
      queryKey: ["draft-gate", a.incidentId, a.languageCode, a.format] as const,
      queryFn: () => api.compose({ alertId: a.incidentId, mode: "demo", languageCode: a.languageCode, format: a.format as Format, translator: "llm" }),
      staleTime: 5 * 60_000,
      retry: false,
    })),
  });
  const out: Record<string, DraftGate> = {};
  unique.forEach((a, i) => {
    const r = results[i];
    if (r?.data) out[draftKey(a)] = { state: "ready", gate: gateSummary(r.data) };
    else if (r?.isError) out[draftKey(a)] = { state: "error", message: r.error instanceof Error ? r.error.message : "The server did not return a result." };
    else out[draftKey(a)] = { state: "loading" };
  });
  return out;
}
