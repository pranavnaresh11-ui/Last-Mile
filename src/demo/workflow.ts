import { DEMO_INCIDENT_ID, routes } from "@/lib/routes";
import type { DemoActivity, DemoNotification, DemoReviewAssignment } from "./types";

/**
 * SAMPLE workflow records around the real Hurricane Ida replay. Show with a DEMO DATA label.
 *
 * Honesty rule: these describe who was asked to do what. They never state a check result.
 * A screen that wants to say "passed automated checks" must read the real gate result and
 * token from /api/compose or /api/verify, not from here.
 */
export const DEMO_REVIEW_ASSIGNMENTS: DemoReviewAssignment[] = [
  {
    id: "rev-ida-bn-wea360",
    incidentId: DEMO_INCIDENT_ID,
    languageCode: "bn",
    format: "wea360",
    reviewerId: "m-rahman",
    requestedById: "m-alvarez",
    state: "pending",
    note: "Please read the 360-character Bengali draft against the English source.",
  },
  {
    id: "rev-ida-vi-wea360",
    incidentId: DEMO_INCIDENT_ID,
    languageCode: "vi",
    format: "wea360",
    reviewerId: "m-tran",
    requestedById: "m-alvarez",
    state: "pending",
    note: "Hold until the draft clears the automated checks.",
  },
];

export const DEMO_NOTIFICATIONS: DemoNotification[] = [
  {
    id: "n-review-bn",
    kind: "review_requested",
    title: "Review requested: Bengali phone alert draft",
    body: "Sofia Alvarez asked Nusrat Rahman to review the Hurricane Ida replay draft.",
    minutesAgo: 6,
    href: routes.translate(DEMO_INCIDENT_ID, { lang: "bn", format: "wea360", mode: "demo" }),
    actorId: "m-alvarez",
  },
  {
    id: "n-open-vi",
    kind: "mention",
    title: "Vietnamese draft needs attention",
    body: "Minh Tran is waiting on the Vietnamese draft. Open it to see what the checks say.",
    minutesAgo: 14,
    href: routes.translate(DEMO_INCIDENT_ID, { lang: "vi", format: "wea360", mode: "demo" }),
    actorId: "m-tran",
  },
  {
    id: "n-incident",
    kind: "warning_update",
    title: "Hurricane Ida replay opened as the current incident",
    body: "A labeled historical replay of the September 2021 New York City flash flood warning.",
    minutesAgo: 31,
    href: routes.incident(DEMO_INCIDENT_ID, { mode: "demo" }),
    actorId: "m-okafor",
  },
];

/** SAMPLE team activity for the Ida replay. People and order are invented; no outcomes are claimed. */
export const DEMO_ACTIVITY: DemoActivity[] = [
  { id: "a-1", incidentId: DEMO_INCIDENT_ID, kind: "warning_received", actorId: null, summary: "Replay loaded from the saved National Weather Service warning.", minutesAgo: 44 },
  { id: "a-2", incidentId: DEMO_INCIDENT_ID, kind: "note", actorId: "m-okafor", summary: "Opened the incident workspace and assigned the team.", minutesAgo: 31 },
  { id: "a-3", incidentId: DEMO_INCIDENT_ID, kind: "languages_identified", actorId: "m-lindqvist", summary: "Reviewed the language estimates for the warning area.", minutesAgo: 22 },
  { id: "a-4", incidentId: DEMO_INCIDENT_ID, kind: "review_requested", actorId: "m-alvarez", summary: "Requested a Bengali review from Nusrat Rahman.", minutesAgo: 6 },
];
