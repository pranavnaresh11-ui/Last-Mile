"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { DEMO_CURRENT_USER_ID, type DemoMember, type DemoRoleId } from "@/demo";
import {
  DEFAULT_ORG_PREFERENCES,
  EMPTY_ORG_DATA,
  type AuditAction,
  type AuditEntry,
  type LocalAssignment,
  type OrgLocalData,
  type OrgPreferences,
  type ReviewDecision,
} from "./logic";

export const ORG_STORAGE_KEY = "last-mile-organization";
const AUDIT_CAP = 200;

/**
 * Changes made on the Organization screen. The roster and the starting assignments are SAMPLE data
 * (src/demo); what a person does to them here is kept in this browser only and written to the audit list.
 * Nothing is sent to a server: this build has no accounts.
 */
interface OrgState extends OrgLocalData {
  hydrated: boolean;
  setRole: (orgId: string, memberId: string, role: DemoRoleId, summary: string) => void;
  addMember: (member: DemoMember, summary: string) => void;
  removeMember: (orgId: string, memberId: string, summary: string) => void;
  setReviewer: (orgId: string, assignmentId: string, reviewerId: string, summary: string) => void;
  addAssignment: (assignment: LocalAssignment, summary: string) => void;
  removeAssignment: (orgId: string, assignmentId: string, summary: string) => void;
  decide: (orgId: string, assignmentId: string, decision: ReviewDecision, summary: string) => void;
  clearDecision: (orgId: string, assignmentId: string, summary: string) => void;
  setShared: (orgId: string, withOrgId: string, shared: boolean, summary: string) => void;
  savePreferences: (orgId: string, preferences: OrgPreferences, summary: string) => void;
  /** Back to the sample as shipped. The audit list keeps one entry saying so. */
  resetWorkspace: (orgId: string) => void;
}

let seq = 0;
function entry(orgId: string, action: AuditAction, summary: string, ref?: string): AuditEntry {
  seq += 1;
  return { id: `au-${Date.now().toString(36)}-${seq}`, at: new Date().toISOString(), orgId, action, summary, actorId: DEMO_CURRENT_USER_ID, ref };
}
const logged = (audit: AuditEntry[], e: AuditEntry): AuditEntry[] => [e, ...audit].slice(0, AUDIT_CAP);

export const useOrgStore = create<OrgState>()(
  persist(
    (set) => ({
      ...EMPTY_ORG_DATA,
      hydrated: false,
      setRole: (orgId, memberId, role, summary) =>
        set((s) => ({ roleOverrides: { ...s.roleOverrides, [memberId]: role }, audit: logged(s.audit, entry(orgId, "role_changed", summary, memberId)) })),
      addMember: (member, summary) =>
        set((s) => ({ addedMembers: [...s.addedMembers.filter((m) => m.id !== member.id), member], audit: logged(s.audit, entry(member.orgId, "member_added", summary, member.id)) })),
      removeMember: (orgId, memberId, summary) =>
        set((s) => ({
          addedMembers: s.addedMembers.filter((m) => m.id !== memberId),
          removedMemberIds: s.removedMemberIds.includes(memberId) ? s.removedMemberIds : [...s.removedMemberIds, memberId],
          audit: logged(s.audit, entry(orgId, "member_removed", summary, memberId)),
        })),
      setReviewer: (orgId, assignmentId, reviewerId, summary) =>
        set((s) => {
          // A new reviewer has not read the text: any earlier decision is dropped.
          const decisions = { ...s.decisions };
          delete decisions[assignmentId];
          return { reviewerOverrides: { ...s.reviewerOverrides, [assignmentId]: reviewerId }, decisions, audit: logged(s.audit, entry(orgId, "reviewer_changed", summary, assignmentId)) };
        }),
      addAssignment: (assignment, summary) =>
        set((s) => ({
          addedAssignments: [...s.addedAssignments.filter((a) => a.id !== assignment.id), assignment],
          removedAssignmentIds: s.removedAssignmentIds.filter((id) => id !== assignment.id),
          audit: logged(s.audit, entry(assignment.orgId, "assignment_created", summary, assignment.id)),
        })),
      removeAssignment: (orgId, assignmentId, summary) =>
        set((s) => {
          const decisions = { ...s.decisions };
          delete decisions[assignmentId];
          return {
            addedAssignments: s.addedAssignments.filter((a) => a.id !== assignmentId),
            removedAssignmentIds: s.removedAssignmentIds.includes(assignmentId) ? s.removedAssignmentIds : [...s.removedAssignmentIds, assignmentId],
            decisions,
            audit: logged(s.audit, entry(orgId, "assignment_removed", summary, assignmentId)),
          };
        }),
      decide: (orgId, assignmentId, decision, summary) =>
        set((s) => ({ decisions: { ...s.decisions, [assignmentId]: decision }, audit: logged(s.audit, entry(orgId, "review_decision", summary, decision.textHash)) })),
      clearDecision: (orgId, assignmentId, summary) =>
        set((s) => {
          const decisions = { ...s.decisions };
          delete decisions[assignmentId];
          return { decisions, audit: logged(s.audit, entry(orgId, "decision_cleared", summary, assignmentId)) };
        }),
      setShared: (orgId, withOrgId, shared, summary) =>
        set((s) => ({
          unsharedOrgIds: shared ? s.unsharedOrgIds.filter((id) => id !== withOrgId) : [...new Set([...s.unsharedOrgIds, withOrgId])],
          audit: logged(s.audit, entry(orgId, "sharing_changed", summary, withOrgId)),
        })),
      savePreferences: (orgId, preferences, summary) =>
        set((s) => ({ preferences: { ...s.preferences, [orgId]: preferences }, audit: logged(s.audit, entry(orgId, "preferences_saved", summary)) })),
      resetWorkspace: (orgId) =>
        set(() => ({ ...EMPTY_ORG_DATA, audit: [entry(orgId, "workspace_reset", "Sample workspace restored: local members, roles, review requests, decisions and earlier audit entries were cleared.")] })),
    }),
    {
      name: ORG_STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      partialize: ({ roleOverrides, addedMembers, removedMemberIds, reviewerOverrides, addedAssignments, removedAssignmentIds, decisions, unsharedOrgIds, preferences, audit }) => ({
        roleOverrides,
        addedMembers,
        removedMemberIds,
        reviewerOverrides,
        addedAssignments,
        removedAssignmentIds,
        decisions,
        unsharedOrgIds,
        preferences,
        audit,
      }),
      // Read after mount (useOrgHydration) so server and first client render match.
      skipHydration: true,
      onRehydrateStorage: () => () => useOrgStore.setState({ hydrated: true }),
    },
  ),
);

export function orgPreferences(preferences: Record<string, OrgPreferences>, orgId: string): OrgPreferences {
  return { ...DEFAULT_ORG_PREFERENCES, ...preferences[orgId] };
}
