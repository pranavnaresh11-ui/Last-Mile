import { COPY, type AlertCurrency, type AlertDetail, type CheckResult, type Format, type GateStatus } from "@/contracts";
import type { StatusKind } from "@/components/common/StatusBadge";
import type { IncidentEvent, IncidentEventKind, MessageSnapshot } from "@/stores/incidentLog";
import { messageKey } from "@/stores/incidentLog";
import { hasCurrentApproval, isForCurrentVersion, type ReviewRecord, type VersionFacts } from "./review";

/* ---------- tabs ---------- */

export const INCIDENT_TABS = [
  { id: "overview", label: "Overview" },
  { id: "map", label: "Map & Impact" },
  { id: "languages", label: "Languages" },
  { id: "messages", label: "Messages" },
  { id: "reviews", label: "Reviews" },
  { id: "exports", label: "Exports" },
  { id: "timeline", label: "Timeline" },
  { id: "audit", label: "Audit History" },
] as const;

export type IncidentTabId = (typeof INCIDENT_TABS)[number]["id"];

export function parseTab(raw: string | null | undefined): IncidentTabId {
  return INCIDENT_TABS.some((t) => t.id === raw) ? (raw as IncidentTabId) : "overview";
}

/* ---------- formats ---------- */

export const FORMAT_ORDER: Format[] = ["wea360", "wea90", "sms", "radio", "flyer"];

export const FORMAT_LABEL: Record<Format, string> = {
  wea360: "Phone alert 360",
  wea90: "Phone alert 90",
  sms: "SMS",
  radio: "Radio script",
  flyer: "Flyer",
};

export const FORMAT_SHORT: Record<Format, string> = { wea360: "360", wea90: "90", sms: "SMS", radio: "Radio", flyer: "Flyer" };

/** Formats the demo serves a precomputed draft for (the flyer is not precomputed: Lane A's choice, A-012). */
export const DEMO_PRECOMPUTED_FORMATS: Format[] = ["wea360", "wea90", "sms", "radio"];

export function parseMessageParam(raw: string | null | undefined): { languageCode: string; format: Format } | null {
  if (!raw) return null;
  const [languageCode, format] = raw.split("-");
  if (!languageCode || !FORMAT_ORDER.includes(format as Format)) return null;
  return { languageCode, format: format as Format };
}

export const messageParam = (languageCode: string, format: Format) => `${languageCode}-${format}`;

/* ---------- time: one format, Eastern Time ---------- */

const ET_PARTS = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  second: "2-digit",
});

/** "Sep 1, 2021, 9:28 PM ET". Every timestamp on the incident screen uses this. */
export function formatET(iso: string | null | undefined, opts: { seconds?: boolean; year?: boolean } = {}): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return null;
  const p = Object.fromEntries(ET_PARTS.formatToParts(d).map((x) => [x.type, x.value]));
  const date = opts.year === false ? `${p.month} ${p.day}` : `${p.month} ${p.day}, ${p.year}`;
  const time = opts.seconds ? `${p.hour}:${p.minute}:${p.second}` : `${p.hour}:${p.minute}`;
  return `${date}, ${time} ${p.dayPeriod} ET`;
}

/* ---------- plain words for raw values ---------- */

const ENUM_WORDS: Record<string, string> = {
  higher_lower: "higher ground",
  do_not_travel_or_drive: "‘do not travel or drive’",
  turn_around: "‘turn around’",
  protective_action: "protective action",
  flash_flood_emergency: "flash flood emergency",
};

/** Replaces snake_case identifiers in a server reason with plain words ("higher_lower" -> "higher ground"). */
export function plainReason(reason: string): string {
  return reason.replace(/\b[a-z]+(?:_[a-z0-9]+)+\b/g, (token) => ENUM_WORDS[token] ?? `‘${token.replaceAll("_", " ")}’`);
}

const PRIORITY_WORDS: Record<string, string> = {
  protective_action: "what to do",
  hazard: "the hazard",
  location: "the place",
  direction: "the direction",
  negation: "the “do not”",
  timing: "the time",
  context: "background context",
};

export function droppedLabel(dropped: string[]): string | null {
  const words = dropped.map((d) => PRIORITY_WORDS[d] ?? d.replaceAll("_", " "));
  return words.length ? `Dropped to fit: ${words.join(", ")}.` : null;
}

export function shortHash(hash: string | null | undefined): string {
  return hash ? hash.slice(0, 10) : "none";
}

/* ---------- incident status ---------- */

export interface IncidentStatusView {
  status: StatusKind;
  label: string;
  reason: string;
}

/** Status comes from the server's alert-status answer. Until it arrives, the replay flag or the expiry time. */
export function incidentStatus(alert: Pick<AlertDetail, "dataMode" | "expires" | "messageType">, currency: AlertCurrency | undefined, now: Date): IncidentStatusView {
  if (currency) {
    switch (currency.status) {
      case "demo":
        return { status: "demo", label: "Historical replay", reason: currency.reason };
      case "current":
        return { status: "live", label: "Active warning", reason: currency.reason };
      case "updated":
        return { status: "stale", label: "Updated by NWS", reason: currency.reason };
      case "cancelled":
        return { status: "blocked", label: "Cancelled by NWS", reason: currency.reason };
      case "expired":
        return { status: "stale", label: "Expired", reason: currency.reason };
      case "simulated_cancelled":
      case "simulated_updated":
        return { status: "simulation", label: "Simulated change", reason: currency.reason };
      default:
        return { status: "warn", label: "Status unknown", reason: currency.reason };
    }
  }
  if (alert.dataMode === "demo") return { status: "demo", label: "Historical replay", reason: "Archived warning shown as a replay." };
  if (alert.expires && new Date(alert.expires).getTime() < now.getTime()) return { status: "stale", label: "Expired", reason: "The warning's expiry time has passed." };
  return { status: "live", label: "Active warning", reason: "From the National Weather Service feed." };
}

/* ---------- message state ---------- */

export function versionFacts(snapshot: MessageSnapshot | undefined, token: { textHash: string } | undefined): VersionFacts {
  if (!snapshot) return { textHash: null, passed: false, tokenHeld: false };
  return {
    textHash: snapshot.gate.textHash,
    passed: snapshot.gate.status === "passed_automated",
    tokenHeld: Boolean(token && token.textHash === snapshot.gate.textHash),
  };
}

export const GATE_STATUS_KIND: Record<GateStatus, StatusKind> = { passed_automated: "pass", failed: "blocked", needs_human: "warn" };

/** The canonical words for a gate status (src/contracts/copy.ts). Never "safe", "certified" or "verified". */
export function gateWord(status: GateStatus): string {
  return COPY.statusLabels[status];
}

export const GATE_SHORT: Record<GateStatus, string> = { passed_automated: "Passed checks", failed: "Blocked", needs_human: "Needs human" };

const couldNotRun = (c: Pick<CheckResult, "status" | "layer" | "reason">) =>
  c.status === "skip" && (/could not run|unavailable|budget reached|rate-limit|HTTP 429/i.test(c.reason) || (c.layer === "model" && !/not requested/i.test(c.reason)));

export interface CheckBreakdown {
  failures: CheckResult[];
  couldNotRun: CheckResult[];
  warnings: CheckResult[];
  passed: CheckResult[];
  skipped: CheckResult[];
}

export function breakdown(checks: CheckResult[]): CheckBreakdown {
  const out: CheckBreakdown = { failures: [], couldNotRun: [], warnings: [], passed: [], skipped: [] };
  for (const c of checks) {
    if (c.status === "fail") out.failures.push(c);
    else if (c.status === "warn") out.warnings.push(c);
    else if (c.status === "pass") out.passed.push(c);
    else if (couldNotRun(c)) out.couldNotRun.push(c);
    else out.skipped.push(c);
  }
  return out;
}

export interface WhyBlocked {
  /** One sentence a non-engineer can read aloud. */
  headline: string;
  /** The failing rows, in the server's order, with plain reasons. */
  reasons: { id: string; label: string; reason: string; kind: "fail" | "could_not_run" }[];
}

/** Why a message cannot be exported, from the server's own check rows. Null when it passed. */
export function whyBlocked(snapshot: Pick<MessageSnapshot, "gate">): WhyBlocked | null {
  const { gate } = snapshot;
  if (gate.status === "passed_automated") return null;
  const b = breakdown(gate.checks);
  const reasons: WhyBlocked["reasons"] = [
    ...b.failures.map((c) => ({ id: c.id, label: c.label, reason: plainReason(c.reason), kind: "fail" as const })),
    ...b.couldNotRun.map((c) => ({ id: c.id, label: c.label, reason: plainReason(c.reason), kind: "could_not_run" as const })),
  ];
  let headline: string;
  if (b.failures.length > 0) {
    const first = b.failures[0] as CheckResult;
    headline = b.failures.length === 1 ? `One check failed: ${first.label}.` : `${b.failures.length} checks failed, starting with ${first.label}.`;
  } else if (b.couldNotRun.length > 0) {
    headline = `${b.couldNotRun.length} ${b.couldNotRun.length === 1 ? "check" : "checks"} could not run, so nothing here counts as a pass.`;
  } else {
    headline = "The server asked for a human to look at this before it goes further.";
  }
  return { headline, reasons };
}

export interface LanguageStory {
  languageCode: string;
  passing: Format[];
  blocked: { format: Format; label: string | null; reason: string | null }[];
  needsHuman: Format[];
  /** "Passed automated checks: Phone alert 360, Radio script" or "Blocked in every format checked". */
  headline: string;
  tone: "pass" | "blocked" | "mixed" | "none";
}

/** The plain story for one language, built only from the results in hand. */
export function languageStory(languageCode: string, snapshots: MessageSnapshot[]): LanguageStory {
  const mine = FORMAT_ORDER.map((f) => snapshots.find((s) => s.languageCode === languageCode && s.format === f)).filter((s): s is MessageSnapshot => Boolean(s));
  const passing = mine.filter((s) => s.gate.status === "passed_automated").map((s) => s.format);
  const needsHuman = mine.filter((s) => s.gate.status === "needs_human").map((s) => s.format);
  const blocked = mine
    .filter((s) => s.gate.status === "failed")
    .map((s) => {
      const first = s.gate.checks.find((c) => c.status === "fail");
      return { format: s.format, label: first?.label ?? null, reason: first ? plainReason(first.reason) : null };
    });
  const list = (fs: Format[]) => fs.map((f) => FORMAT_LABEL[f]).join(", ");
  let headline: string;
  let tone: LanguageStory["tone"];
  if (mine.length === 0) {
    headline = "No draft checked in this session";
    tone = "none";
  } else if (passing.length === mine.length) {
    headline = `Passed automated checks in every format checked (${list(passing)})`;
    tone = "pass";
  } else if (passing.length > 0) {
    headline = `Passed automated checks: ${list(passing)}`;
    tone = "mixed";
  } else if (blocked.length > 0) {
    headline = blocked.length === mine.length ? "Blocked in every format checked" : `Blocked: ${list(blocked.map((b) => b.format))}`;
    tone = "blocked";
  } else {
    headline = `Needs human review: ${list(needsHuman)}`;
    tone = "mixed";
  }
  return { languageCode, passing, blocked, needsHuman, headline, tone };
}

export interface WorkflowCounts {
  drafts: number;
  inProgress: number;
  passed: number;
  pendingReviews: number;
  approved: number;
  exportsPrepared: number;
}

/** Counts for the overview. Every number is counted from results and actions in this session. */
export function workflowCounts(
  snapshots: MessageSnapshot[],
  reviews: Record<string, ReviewRecord>,
  version: (languageCode: string, format: Format) => VersionFacts,
  events: IncidentEvent[],
): WorkflowCounts {
  let passed = 0, approved = 0;
  for (const s of snapshots) {
    if (s.gate.status === "passed_automated") passed += 1;
    if (hasCurrentApproval(reviews[messageKey(s.languageCode, s.format)], version(s.languageCode, s.format))) approved += 1;
  }
  const pendingReviews = Object.values(reviews).filter((r) => r.state === "pending").length;
  return {
    drafts: snapshots.length,
    inProgress: snapshots.length - passed,
    passed,
    pendingReviews,
    approved,
    exportsPrepared: events.filter((e) => e.kind === "export_prepared").length,
  };
}

/** The review state to show for a message: a decision about an older version reads as pending. */
export function reviewStatusKind(review: ReviewRecord | undefined, version: VersionFacts): { status: StatusKind; label: string } {
  if (!review || review.state === "unrequested") return { status: "not_checked", label: "No review requested" };
  if (review.state === "pending" || !isForCurrentVersion(review, version)) return { status: "pending", label: "Pending review" };
  if (review.state === "approved") return { status: "approved", label: "Approved by reviewer" };
  if (review.state === "rejected") return { status: "rejected", label: "Rejected by reviewer" };
  return { status: "changes_requested", label: "Changes requested" };
}

/* ---------- events ---------- */

export type EventCategory = "warning" | "analysis" | "messages" | "reviews" | "exports" | "team";

export const EVENT_CATEGORY: Record<IncidentEventKind, EventCategory> = {
  incident_opened: "warning",
  impact_computed: "analysis",
  languages_identified: "analysis",
  draft_created: "messages",
  verification_performed: "messages",
  message_edited: "messages",
  reviewer_assigned: "reviews",
  review_requested: "reviews",
  review_decision: "reviews",
  approval_cleared: "reviews",
  export_prepared: "exports",
  export_blocked: "exports",
  assignee_changed: "team",
  escalation_changed: "team",
  comment_added: "team",
  note_added: "team",
};

export const CATEGORY_LABEL: Record<EventCategory, string> = {
  warning: "Warning",
  analysis: "Analysis",
  messages: "Messages",
  reviews: "Reviews",
  exports: "Exports",
  team: "Team",
};

export const EVENT_LABEL: Record<IncidentEventKind, string> = {
  incident_opened: "Warning received",
  impact_computed: "Geographic analysis completed",
  languages_identified: "Languages identified",
  draft_created: "Draft created",
  verification_performed: "Verification performed",
  message_edited: "Message edited",
  reviewer_assigned: "Reviewer assigned",
  review_requested: "Review requested",
  review_decision: "Review decision",
  approval_cleared: "Decision cleared",
  export_prepared: "Export prepared",
  export_blocked: "Export blocked",
  assignee_changed: "Team changed",
  escalation_changed: "Escalation changed",
  comment_added: "Comment",
  note_added: "Internal note",
};

export interface EventContext {
  languageName: (code: string) => string;
  memberName: (id: string | null | undefined) => string | null;
}

export interface EventView {
  title: string;
  body: string | null;
  status: StatusKind | null;
  /** "Dana Okafor" (sample person), "Last Mile server" or null. */
  actor: string | null;
  /** True when the actor is a sample person from src/demo. */
  actorIsSample: boolean;
}

const ESCALATION_WORD: Record<string, string> = { routine: "Routine", elevated: "Elevated", escalated: "Escalated to the incident lead" };

function subject(e: IncidentEvent, ctx: EventContext): string {
  if (!e.languageCode) return "";
  return `${ctx.languageName(e.languageCode)}${e.format ? `, ${FORMAT_LABEL[e.format]}` : ""}`;
}

/** One event in plain words. Reads only what the event recorded. */
export function describeEvent(e: IncidentEvent, ctx: EventContext): EventView {
  const d = e.detail ?? {};
  const who = ctx.memberName(e.actorId);
  const actor = who ?? (e.origin === "server" ? "Last Mile server" : null);
  const base = { actor, actorIsSample: Boolean(who) };
  const subj = subject(e, ctx);
  switch (e.kind) {
    case "incident_opened":
      return { ...base, title: "Warning opened in this workspace", body: typeof d.event === "string" ? `${d.event}${typeof d.sender === "string" ? `, from ${d.sender}` : ""}.` : null, status: d.dataMode === "demo" ? "demo" : "live" };
    case "impact_computed":
      return {
        ...base,
        title: "Geographic analysis completed",
        body: typeof d.units === "number" ? `${new Intl.NumberFormat("en-US").format(d.units)} Census areas intersect the warning (${String(d.level)} level). ${String(d.vintage ?? "")}`.trim() : null,
        status: "info",
      };
    case "languages_identified":
      return { ...base, title: "Languages identified", body: typeof d.languages === "number" ? `${d.languages} languages or language groups in the area; ${String(d.supported ?? 0)} can be drafted and checked here.` : null, status: "info" };
    case "draft_created":
      return {
        ...base,
        title: `Draft ${d.precomputed ? "loaded" : "created"}: ${subj}`,
        body: [d.precomputed ? "Precomputed demo result." : null, d.translator === "fcc_template" ? "FCC official template." : null, typeof d.attempts === "number" ? `${d.attempts} ${d.attempts === 1 ? "attempt" : "attempts"}.` : null]
          .filter(Boolean)
          .join(" ") || null,
        status: "draft",
      };
    case "verification_performed": {
      const status = e.gateStatus ?? "needs_human";
      const parts = [
        typeof d.passed === "number" ? `${d.passed} passed` : null,
        typeof d.failed === "number" && d.failed > 0 ? `${d.failed} failed` : null,
        typeof d.couldNotRun === "number" && d.couldNotRun > 0 ? `${d.couldNotRun} could not run` : null,
        typeof d.warned === "number" && d.warned > 0 ? `${d.warned} with a warning` : null,
      ].filter(Boolean);
      const first = typeof d.firstFailure === "string" ? ` First failure: ${d.firstFailure}.` : "";
      return { ...base, title: `${gateWord(status)}: ${subj}`, body: `${parts.join(", ")}.${first}`, status: GATE_STATUS_KIND[status] };
    }
    case "message_edited":
      return { ...base, actor: null, actorIsSample: false, title: `Message edited: ${subj}`, body: `Version ${shortHash(String(d.previousHash ?? ""))} became ${shortHash(String(d.newHash ?? ""))}. Earlier checks and decisions no longer apply.`, status: "draft" };
    case "reviewer_assigned":
      return { ...base, title: `Reviewer ${d.reviewerId ? "assigned" : "removed"}: ${subj}`, body: d.reviewerId ? `${ctx.memberName(String(d.reviewerId)) ?? "Reviewer"} will review this message.` : null, status: "info" };
    case "review_requested":
      return { ...base, title: `Review requested: ${subj}`, body: e.note ?? (d.reviewerId ? `Sent to ${ctx.memberName(String(d.reviewerId)) ?? "the reviewer"}.` : null), status: "pending" };
    case "review_decision": {
      const decision = String(d.decision);
      const status: StatusKind = decision === "approved" ? "approved" : decision === "rejected" ? "rejected" : "changes_requested";
      const word = decision === "approved" ? "Approved" : decision === "rejected" ? "Rejected" : "Changes requested";
      return { ...base, title: `${word}: ${subj}`, body: e.note ?? null, status };
    }
    case "approval_cleared":
      return { ...base, title: `Decision cleared: ${subj}`, body: "The text changed, so the earlier decision no longer applies.", status: "stale" };
    case "export_prepared":
      return { ...base, title: `Export prepared: ${subj}`, body: "Unofficial draft with its verification record. Nothing was sent.", status: "pass" };
    case "export_blocked":
      return { ...base, title: `Export blocked${subj ? `: ${subj}` : ""}`, body: typeof d.reason === "string" ? d.reason : null, status: "blocked" };
    case "assignee_changed":
      return { ...base, title: `${ctx.memberName(String(d.memberId)) ?? "A member"} ${d.change === "removed" ? "removed from" : "added to"} the incident team`, body: null, status: "info" };
    case "escalation_changed":
      return { ...base, title: `Escalation: ${ESCALATION_WORD[String(d.to)] ?? String(d.to)}`, body: e.note ?? null, status: d.to === "escalated" ? "warn" : "info" };
    case "comment_added":
      return { ...base, title: subj ? `Comment on ${subj}` : "Comment", body: e.note ?? null, status: "info" };
    case "note_added":
      return { ...base, title: subj ? `Internal note on ${subj}` : "Internal note", body: e.note ?? null, status: "info" };
  }
}

/* ---------- audit export ---------- */

const csvCell = (v: unknown) => {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};

/** The audit log as CSV, one event per row, exactly as recorded. */
export function auditCsv(events: IncidentEvent[]): string {
  const header = ["time_utc", "event", "origin", "language", "format", "text_hash", "gate_status", "acted_as_sample_person", "note", "detail"];
  const rows = events.map((e) =>
    [e.at, e.kind, e.origin, e.languageCode ?? "", e.format ?? "", e.textHash ?? "", e.gateStatus ?? "", e.actorId ?? "", e.note ?? "", e.detail ? JSON.stringify(e.detail) : ""].map(csvCell).join(","),
  );
  return [header.join(","), ...rows].join("\n");
}

export function safeFilePart(s: string): string {
  return s.replace(/[^A-Za-z0-9._-]+/g, "_").slice(0, 60);
}
