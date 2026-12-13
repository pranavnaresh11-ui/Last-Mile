import type { ComposeResult, Format, GateStatus } from "@/contracts";
import {
  DEMO_MEMBERS,
  DEMO_ORGANIZATIONS,
  DEMO_REVIEW_ASSIGNMENTS,
  demoRole,
  type DemoMember,
  type DemoReviewAssignment,
  type DemoReviewState,
  type DemoRole,
  type DemoRoleId,
} from "@/demo";
import { FORMAT_TABS } from "@/features/studio/logic";
import { couldNotRun } from "@/features/verification/logic";

/**
 * Pure logic for the Organization screen.
 *
 * What is SAMPLE (src/demo, always labeled DEMO DATA): the organizations, the people, their roles and
 * the starting review assignments. What is REAL: the automated-check result of each draft (read from
 * /api/compose), the incident (the archived Ida warning from /api/alerts) and the audit history, which
 * records the actions actually taken in this browser.
 */

/* ---------- tabs ---------- */

export const ORG_TABS = [
  { id: "overview", label: "Profile" },
  { id: "members", label: "Members" },
  { id: "roles", label: "Roles and permissions" },
  { id: "reviews", label: "Review assignments" },
  { id: "incidents", label: "Shared incidents" },
  { id: "activity", label: "Activity" },
  { id: "audit", label: "Audit history" },
  { id: "preferences", label: "Preferences" },
] as const;
export type OrgTab = (typeof ORG_TABS)[number]["id"];

export function parseOrgTab(raw: string | null | undefined): OrgTab {
  return ORG_TABS.some((t) => t.id === raw) ? (raw as OrgTab) : "overview";
}

/* ---------- local changes on top of the sample roster ---------- */

export interface LocalAssignment extends DemoReviewAssignment {
  orgId: string;
  /** True when it was created in this browser rather than shipped with the sample. */
  local: boolean;
}

/** A person's decision on one exact draft text. `textHash` is the server's hash of the text they read. */
export interface ReviewDecision {
  state: Exclude<DemoReviewState, "pending">;
  textHash: string;
  note: string;
  decidedAt: string;
  reviewerId: string;
}

export type AuditAction =
  | "member_added"
  | "member_removed"
  | "role_changed"
  | "reviewer_changed"
  | "assignment_created"
  | "assignment_removed"
  | "review_decision"
  | "decision_cleared"
  | "sharing_changed"
  | "preferences_saved"
  | "workspace_reset";

export const AUDIT_ACTION_LABEL: Record<AuditAction, string> = {
  member_added: "Member added",
  member_removed: "Member removed",
  role_changed: "Role changed",
  reviewer_changed: "Reviewer changed",
  assignment_created: "Review requested",
  assignment_removed: "Review request withdrawn",
  review_decision: "Review decision",
  decision_cleared: "Decision cleared",
  sharing_changed: "Sharing changed",
  preferences_saved: "Preferences saved",
  workspace_reset: "Sample workspace reset",
};

export interface AuditEntry {
  id: string;
  /** ISO time the action was taken in this browser. */
  at: string;
  orgId: string;
  action: AuditAction;
  summary: string;
  /** The sample user acting (there is no sign-in). */
  actorId: string;
  /** A technical reference: a text hash, a member id or an assignment id. */
  ref?: string;
}

export interface OrgPreferences {
  /** Note prefilled on a new review request. */
  requestNote: string;
  auditFormat: "csv" | "json";
  /** Show system events (no person) in the activity feed. */
  showSystemActivity: boolean;
}

export const DEFAULT_ORG_PREFERENCES: OrgPreferences = {
  requestNote: "Please read the draft against the English source before it is shared.",
  auditFormat: "csv",
  showSystemActivity: true,
};

export const REQUEST_NOTE_MAX = 240;

export interface OrgLocalData {
  roleOverrides: Record<string, DemoRoleId>;
  addedMembers: DemoMember[];
  removedMemberIds: string[];
  reviewerOverrides: Record<string, string>;
  addedAssignments: LocalAssignment[];
  removedAssignmentIds: string[];
  decisions: Record<string, ReviewDecision>;
  /** Organizations the Ida replay workspace is no longer shared with. */
  unsharedOrgIds: string[];
  preferences: Record<string, OrgPreferences>;
  audit: AuditEntry[];
}

export const EMPTY_ORG_DATA: OrgLocalData = {
  roleOverrides: {},
  addedMembers: [],
  removedMemberIds: [],
  reviewerOverrides: {},
  addedAssignments: [],
  removedAssignmentIds: [],
  decisions: {},
  unsharedOrgIds: [],
  preferences: {},
  audit: [],
};

export interface RosterMember extends DemoMember {
  /** Added in this browser. */
  local: boolean;
  /** The role shipped with the sample, when it was changed here. */
  originalRole: DemoRoleId | null;
}

type RosterData = Pick<OrgLocalData, "roleOverrides" | "addedMembers" | "removedMemberIds">;

/** The organization's people: the sample roster with this browser's additions, removals and role changes. */
export function rosterFor(orgId: string, data: RosterData): RosterMember[] {
  const base = DEMO_MEMBERS.filter((m) => m.orgId === orgId).map((m) => ({ ...m, local: false }));
  const added = data.addedMembers.filter((m) => m.orgId === orgId).map((m) => ({ ...m, local: true }));
  return [...base, ...added]
    .filter((m) => !data.removedMemberIds.includes(m.id))
    .map((m) => {
      const override = data.roleOverrides[m.id];
      return override && override !== m.role ? { ...m, role: override, originalRole: m.role } : { ...m, originalRole: null };
    });
}

/** Anyone in any organization, with local changes applied (for names in tables and the audit history). */
export function findMember(id: string | null | undefined, data: RosterData): RosterMember | null {
  if (!id) return null;
  for (const org of DEMO_ORGANIZATIONS) {
    const hit = rosterFor(org.id, data).find((m) => m.id === id);
    if (hit) return hit;
  }
  const removed = [...DEMO_MEMBERS, ...data.addedMembers].find((m) => m.id === id);
  return removed ? { ...removed, local: false, originalRole: null } : null;
}

export function roleCounts(roster: RosterMember[]): Record<DemoRoleId, number> {
  const out: Record<DemoRoleId, number> = { incident_lead: 0, public_information: 0, language_reviewer: 0, gis_analyst: 0, observer: 0 };
  for (const m of roster) out[m.role] += 1;
  return out;
}

/** People who may review a draft in this language: the role allows reviewing and they read the language. */
export function eligibleReviewers(roster: RosterMember[], languageCode: string): RosterMember[] {
  return roster.filter((m) => demoRole(m.role)?.permissions.reviewMessages && m.reviewLanguages.includes(languageCode));
}

/** Why a role change is refused, or null when it is fine. */
export function roleChangeBlocked(roster: RosterMember[], memberId: string, next: DemoRoleId): string | null {
  const member = roster.find((m) => m.id === memberId);
  if (!member || member.role === next) return null;
  if (member.role === "incident_lead" && roster.filter((m) => m.role === "incident_lead").length <= 1) {
    return "An organization needs at least one incident lead. Give the role to someone else first.";
  }
  return null;
}

/** Why a person cannot be removed, or null when they can. */
export function removalBlocked(roster: RosterMember[], memberId: string, assignments: LocalAssignment[], currentUserId: string): string | null {
  if (memberId === currentUserId) return "You cannot remove yourself.";
  const member = roster.find((m) => m.id === memberId);
  if (!member) return null;
  if (member.role === "incident_lead" && roster.filter((m) => m.role === "incident_lead").length <= 1) return "This is the only incident lead.";
  if (assignments.some((a) => a.reviewerId === memberId)) return "This person has review assignments. Reassign them first.";
  return null;
}

type AssignmentData = Pick<OrgLocalData, "reviewerOverrides" | "addedAssignments" | "removedAssignmentIds">;

/** Review assignments for an organization: the sample ones (by the reviewer's organization) plus local ones. */
export function assignmentsFor(orgId: string, data: AssignmentData): LocalAssignment[] {
  const base: LocalAssignment[] = DEMO_REVIEW_ASSIGNMENTS.map((a) => ({
    ...a,
    orgId: DEMO_MEMBERS.find((m) => m.id === a.reviewerId)?.orgId ?? "",
    local: false,
  }));
  return [...base, ...data.addedAssignments]
    .filter((a) => a.orgId === orgId && !data.removedAssignmentIds.includes(a.id))
    .map((a) => {
      const reviewerId = data.reviewerOverrides[a.id];
      return reviewerId ? { ...a, reviewerId } : a;
    });
}

export function assignmentId(orgId: string, languageCode: string, format: string): string {
  return `rev-local-${orgId}-${languageCode}-${format}`;
}

/* ---------- formats ---------- */

export const FORMAT_LABEL: Record<Format, string> = Object.fromEntries(FORMAT_TABS.map((t) => [t.format, t.label])) as Record<Format, string>;

/** Formats a review can be requested for: the ones with a draft the server can load for the replay. */
export const REVIEWABLE_FORMATS: Format[] = FORMAT_TABS.filter((t) => t.demoPrecomputed).map((t) => t.format);

/* ---------- the real automated-check result of a draft ---------- */

export interface GateSummary {
  status: GateStatus;
  /** Server hash of the exact text that was checked. */
  textHash: string;
  /** True only when the server signed a token for this text (a real pass). */
  hasToken: boolean;
  failed: { label: string; reason: string }[];
  couldNotRun: number;
  checkedAt: string;
  candidateText: string;
  note: string | null;
}

export function gateSummary(result: Pick<ComposeResult, "final" | "note">): GateSummary {
  const g = result.final;
  return {
    status: g.status,
    textHash: g.textHash,
    hasToken: Boolean(g.token),
    failed: g.checks.filter((c) => c.status === "fail").map((c) => ({ label: c.label, reason: c.reason })),
    couldNotRun: g.checks.filter((c) => couldNotRun(c)).length,
    checkedAt: g.checkedAt,
    candidateText: g.candidateText,
    note: result.note,
  };
}

/** A real pass: the server says passed_automated AND signed a token for this exact text. */
export function isRealPass(gate: GateSummary | null | undefined): boolean {
  return Boolean(gate && gate.status === "passed_automated" && gate.hasToken);
}

export const GATE_WORD: Record<GateStatus, string> = {
  passed_automated: "Passed automated checks",
  failed: "Failed automated checks",
  needs_human: "Needs a human decision",
};

/** Why approval is not offered, or null when a reviewer may approve this exact text. */
export function approvalBlocked(gate: GateSummary | null | undefined): string | null {
  if (!gate) return "The automated checks have not returned a result for this draft, so there is nothing to approve yet.";
  if (gate.status === "failed") return "The draft failed automated checks. A draft that fails cannot be approved: it has to be fixed and checked again.";
  if (gate.status === "needs_human") return "The checks could not reach a pass on their own. Open the draft to see which checks need a person, then check it again.";
  if (!gate.hasToken) return "The server did not sign a pass for this text, so it cannot be approved.";
  return null;
}

export interface ReviewView {
  state: DemoReviewState;
  /** The decision still standing, if any. */
  decision: ReviewDecision | null;
  /** A decision exists but no longer counts, and why. */
  lapsed: string | null;
}

/**
 * The review state to show. A decision counts only for the exact text it was given for:
 * if the server's current draft has a different hash, the decision has lapsed and the review is pending again.
 * An approval also lapses when the current draft no longer has a real pass.
 */
export function reviewView(decision: ReviewDecision | undefined, gate: GateSummary | null | undefined): ReviewView {
  if (!decision) return { state: "pending", decision: null, lapsed: null };
  if (gate && gate.textHash !== decision.textHash) {
    return { state: "pending", decision: null, lapsed: "The draft text changed after the decision, so the decision no longer applies." };
  }
  if (decision.state === "approved" && gate && !isRealPass(gate)) {
    return { state: "pending", decision: null, lapsed: "The approved text no longer passes the automated checks, so the approval no longer applies." };
  }
  return { state: decision.state, decision, lapsed: null };
}

export const shortHash = (hash: string): string => hash.slice(0, 10);

/* ---------- forms ---------- */

export interface MemberInput {
  name: string;
  title: string;
  email: string;
  role: DemoRoleId;
  reviewLanguages: string[];
}

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : (parts[0]?.[1] ?? "");
  return (first + last).toUpperCase();
}

/** Only addresses that cannot reach a real person: this build sends nothing, and sample people stay sample. */
export const SAMPLE_EMAIL_PATTERN = /^[a-z0-9._%+-]+@([a-z0-9-]+\.)?example\.org$/i;

export function roleAllowsReview(role: DemoRoleId): boolean {
  return Boolean(demoRole(role)?.permissions.reviewMessages);
}

export const PERMISSION_COLUMNS: { key: keyof DemoRole["permissions"]; label: string; detail: string }[] = [
  { key: "composeDrafts", label: "Draft messages", detail: "Compose or paste a draft in the translation workspace." },
  { key: "runChecks", label: "Run checks", detail: "Send a draft through the automated checks." },
  { key: "reviewMessages", label: "Review drafts", detail: "Approve, reject or ask for changes on an exact draft text." },
  { key: "exportDrafts", label: "Export drafts", detail: "Export a draft that passed the automated checks as an unofficial draft." },
  { key: "manageTeam", label: "Manage team", detail: "Add people, change roles and assign reviewers." },
];

/* ---------- audit export ---------- */

const csvCell = (v: string): string => {
  // Neutralise spreadsheet formulas, then quote.
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return `"${safe.replace(/"/g, '""')}"`;
};

export function auditToCsv(entries: AuditEntry[], nameOf: (id: string) => string): string {
  const rows = [["time_utc", "organization", "action", "summary", "actor", "reference"]];
  for (const e of entries) rows.push([e.at, e.orgId, AUDIT_ACTION_LABEL[e.action], e.summary, `${nameOf(e.actorId)} (sample user)`, e.ref ?? ""]);
  return rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

const ET = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York", timeZoneName: "short" });

/** One timestamp format everywhere: Eastern Time, e.g. "Dec 13, 2026, 9:40 AM EST". */
export function formatEt(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isFinite(d.getTime()) ? ET.format(d) : null;
}

export function minutesAgoLabel(minutes: number): string {
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${Math.round(minutes)} min ago`;
  const h = Math.round(minutes / 60);
  return h < 24 ? `${h} h ago` : `${Math.round(h / 24)} d ago`;
}
