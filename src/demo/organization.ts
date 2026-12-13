import type { DemoMember, DemoOrganization, DemoRole } from "./types";

/** SAMPLE organizations. Fictional: no real agency is represented. Show with a DEMO DATA label. */
export const DEMO_ORGANIZATIONS: DemoOrganization[] = [
  {
    id: "org-eastbank",
    name: "Eastbank Office of Emergency Management",
    shortName: "Eastbank OEM",
    kind: "Local emergency management (sample)",
    jurisdiction: "Sample jurisdiction",
    initials: "EO",
  },
  {
    id: "org-harbor",
    name: "Harbor Community Language Alliance",
    shortName: "Harbor Language Alliance",
    kind: "Community organization (sample)",
    jurisdiction: "Sample jurisdiction",
    initials: "HL",
  },
];

export const DEFAULT_DEMO_ORG_ID = "org-eastbank";

export const DEMO_ROLES: DemoRole[] = [
  {
    id: "incident_lead",
    name: "Incident lead",
    description: "Runs the incident workspace and assigns reviewers.",
    permissions: { composeDrafts: true, runChecks: true, reviewMessages: true, exportDrafts: true, manageTeam: true },
  },
  {
    id: "public_information",
    name: "Public information officer",
    description: "Drafts messages and prepares checked drafts for a human alert originator.",
    permissions: { composeDrafts: true, runChecks: true, reviewMessages: false, exportDrafts: true, manageTeam: false },
  },
  {
    id: "language_reviewer",
    name: "Language reviewer",
    description: "Reads a draft in their language and approves, rejects or asks for changes.",
    permissions: { composeDrafts: false, runChecks: true, reviewMessages: true, exportDrafts: false, manageTeam: false },
  },
  {
    id: "gis_analyst",
    name: "GIS analyst",
    description: "Works with warning areas and Census estimates.",
    permissions: { composeDrafts: false, runChecks: false, reviewMessages: false, exportDrafts: false, manageTeam: false },
  },
  {
    id: "observer",
    name: "Observer",
    description: "Read-only access.",
    permissions: { composeDrafts: false, runChecks: false, reviewMessages: false, exportDrafts: false, manageTeam: false },
  },
];

/** SAMPLE people. Fictional names, example.org addresses. */
export const DEMO_MEMBERS: DemoMember[] = [
  { id: "m-okafor", orgId: "org-eastbank", name: "Dana Okafor", initials: "DO", title: "Duty officer", role: "incident_lead", reviewLanguages: [], email: "dana.okafor@example.org" },
  { id: "m-rahman", orgId: "org-eastbank", name: "Nusrat Rahman", initials: "NR", title: "Community liaison", role: "language_reviewer", reviewLanguages: ["bn"], email: "nusrat.rahman@example.org" },
  { id: "m-tran", orgId: "org-eastbank", name: "Minh Tran", initials: "MT", title: "Outreach coordinator", role: "language_reviewer", reviewLanguages: ["vi"], email: "minh.tran@example.org" },
  { id: "m-alvarez", orgId: "org-eastbank", name: "Sofia Alvarez", initials: "SA", title: "Public information officer", role: "public_information", reviewLanguages: [], email: "sofia.alvarez@example.org" },
  { id: "m-lindqvist", orgId: "org-eastbank", name: "Erik Lindqvist", initials: "EL", title: "GIS analyst", role: "gis_analyst", reviewLanguages: [], email: "erik.lindqvist@example.org" },
  { id: "m-begum", orgId: "org-harbor", name: "Farida Begum", initials: "FB", title: "Program director", role: "incident_lead", reviewLanguages: ["bn"], email: "farida.begum@example.org" },
  { id: "m-nguyen", orgId: "org-harbor", name: "Lan Nguyen", initials: "LN", title: "Volunteer interpreter", role: "language_reviewer", reviewLanguages: ["vi"], email: "lan.nguyen@example.org" },
];

/** The signed-in person in the sample. There is no real sign-in. */
export const DEMO_CURRENT_USER_ID = "m-okafor";

export function demoOrg(id: string): DemoOrganization {
  return DEMO_ORGANIZATIONS.find((o) => o.id === id) ?? (DEMO_ORGANIZATIONS[0] as DemoOrganization);
}

export function demoMember(id: string | null | undefined): DemoMember | null {
  return DEMO_MEMBERS.find((m) => m.id === id) ?? null;
}

export function demoMembersOf(orgId: string): DemoMember[] {
  return DEMO_MEMBERS.filter((m) => m.orgId === orgId);
}

export function demoRole(id: string): DemoRole | null {
  return DEMO_ROLES.find((r) => r.id === id) ?? null;
}
