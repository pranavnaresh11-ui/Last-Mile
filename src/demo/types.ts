/**
 * Typed models for SAMPLE data. Everything under src/demo/** is invented for the demonstration
 * (organization, people, notifications, review assignments, activity) and must be shown with a
 * visible DEMO DATA label (use <DemoBadge /> from @/components/common/DemoBadge).
 *
 * Real data never lives here: alerts, impact, languages, verification results, export tokens and
 * metrics come from the API hooks in src/hooks/api.ts and the loaders in src/features/**.
 * Demo records may POINT at real things (the Hurricane Ida replay id, a language code) but must
 * never state a verification outcome, count or population that the server did not produce.
 */
export type DemoRoleId = "incident_lead" | "public_information" | "language_reviewer" | "gis_analyst" | "observer";

export interface DemoRole {
  id: DemoRoleId;
  name: string;
  description: string;
  permissions: {
    composeDrafts: boolean;
    runChecks: boolean;
    reviewMessages: boolean;
    exportDrafts: boolean;
    manageTeam: boolean;
  };
}

export interface DemoOrganization {
  id: string;
  name: string;
  shortName: string;
  kind: string;
  jurisdiction: string;
  /** Two letters for the avatar tile. */
  initials: string;
}

export interface DemoMember {
  id: string;
  orgId: string;
  name: string;
  initials: string;
  title: string;
  role: DemoRoleId;
  /** Language codes this person can review (must exist in /api/languages to be assignable). */
  reviewLanguages: string[];
  /** A clearly non-deliverable address (example.org). */
  email: string;
}

/** No "check passed/failed" kinds on purpose: a sample record must never state a verification outcome. */
export type DemoNotificationKind = "review_requested" | "warning_update" | "mention";

export interface DemoNotification {
  id: string;
  kind: DemoNotificationKind;
  title: string;
  body: string;
  /** Minutes before "now" at render time, so the list never shows a fake wall-clock time. */
  minutesAgo: number;
  /** Where it leads. Always a real route. */
  href: string;
  actorId?: string;
}

export type DemoReviewState = "pending" | "approved" | "rejected" | "changes_requested";

export interface DemoReviewAssignment {
  id: string;
  incidentId: string;
  languageCode: string;
  format: string;
  reviewerId: string;
  requestedById: string;
  /** The starting state in the sample. Screens keep the live state in client state. */
  state: DemoReviewState;
  note?: string;
}

export type DemoActivityKind =
  | "warning_received"
  | "analysis_completed"
  | "languages_identified"
  | "draft_created"
  | "verification_performed"
  | "message_edited"
  | "review_requested"
  | "review_decision"
  | "export_prepared"
  | "note";

export interface DemoActivity {
  id: string;
  incidentId: string;
  kind: DemoActivityKind;
  actorId: string | null; // null = the system
  summary: string;
  minutesAgo: number;
}
