/**
 * What a design may say about its message. Pure logic, no React.
 *
 * A design is "checked" only when all of these hold:
 *   1. it is linked to a message (incident, language, format);
 *   2. the server's current result for that message passed automated checks AND carries a signed token;
 *   3. the server's current text is the version the design was laid out for (same hash);
 *   4. the message text on the canvas is exactly that text;
 *   5. the message text is actually on the canvas.
 * A design is "approved" only when it is checked and a person approved that exact text hash.
 * Anything else carries the UNOFFICIAL DRAFT watermark, on screen and in every export.
 * While the server result is loading or unreachable the design counts as not checked.
 */
import { COPY, type AlertDetail, type Format, type GateResult } from "@/contracts";
import type { StatusKind } from "@/components/common/StatusBadge";
import { isPlaceholderGate } from "@/features/studio/logic";
import type { Binding, MessageLink } from "./model";

export type Verification =
  | "passed" // real server pass with a signed token, for the version on the canvas
  | "unsigned" // the server says passed but could not sign it: not treated as a pass
  | "failed"
  | "needs_human"
  | "outdated" // the linked version is no longer the server's current version
  | "unavailable" // no result could be loaded
  | "loading"
  | "no_link";

export interface ReviewRecord {
  /** The exact text version this decision is for. */
  textHash: string;
  decision: "approved" | "rejected";
  note: string;
  reviewerName: string;
  at: string;
}

export type LoadState = "idle" | "loading" | "ready" | "error";

export interface DesignStatusInput {
  link: MessageLink | null;
  /** The server's current gate result for the linked incident, language and format. */
  current: GateResult | null;
  currentState: LoadState;
  /** Text of every canvas element bound to the linked message. */
  canvasMessageTexts: string[];
  /** A person's decision recorded for some text hash (compared against the link here). */
  review: ReviewRecord | null;
  /** Version of the warning as the server reports it now, when known. */
  currentAlertVersion?: string | null;
}

export type Watermark = "not_checked" | "not_reviewed" | "none";

export interface DesignStatus {
  verification: Verification;
  needsUpdate: boolean;
  canvasEdited: boolean;
  messageOnCanvas: boolean;
  checked: boolean;
  review: "approved" | "rejected" | "not_reviewed";
  approved: boolean;
  watermark: Watermark;
  /** Plain-language reasons the design is not checked or not approved. Empty when approved. */
  reasons: string[];
}

export const WATERMARK_TEXT: Record<Exclude<Watermark, "none">, string> = {
  not_checked: "UNOFFICIAL DRAFT — NOT CHECKED",
  not_reviewed: "UNOFFICIAL DRAFT — NOT REVIEWED",
};

const nfc = (s: string) => s.normalize("NFC").trim();

/** Text comparison used everywhere a canvas text is matched to a checked text. */
export function sameText(a: string | null | undefined, b: string | null | undefined): boolean {
  return typeof a === "string" && typeof b === "string" && nfc(a) === nfc(b);
}

export function hasSignedPass(g: GateResult | null): boolean {
  return g !== null && !isPlaceholderGate(g) && g.status === "passed_automated" && typeof g.token === "string" && g.token.length > 0;
}

export function designStatus(input: DesignStatusInput): DesignStatus {
  const { link, current, currentState, canvasMessageTexts, review } = input;
  const base: DesignStatus = {
    verification: "no_link",
    needsUpdate: false,
    canvasEdited: false,
    messageOnCanvas: canvasMessageTexts.length > 0,
    checked: false,
    review: "not_reviewed",
    approved: false,
    watermark: "not_checked",
    reasons: [],
  };
  if (!link) return { ...base, reasons: ["No message is linked to this design."] };

  if (currentState === "loading" || currentState === "idle") {
    return { ...base, verification: "loading", reasons: ["Loading the server's result for the linked message."] };
  }
  if (!current || currentState === "error" || isPlaceholderGate(current)) {
    return { ...base, verification: "unavailable", reasons: ["The server has no checked draft for this incident, language and format."] };
  }

  const reasons: string[] = [];
  const versionMoved =
    Boolean(link.alertVersion) && Boolean(input.currentAlertVersion) && link.alertVersion !== input.currentAlertVersion;
  const needsUpdate = (link.textHash !== null && link.textHash !== current.textHash) || versionMoved;
  const placed = link.textHash !== null;
  const canvasEdited = placed && canvasMessageTexts.some((t) => !sameText(t, link.text));

  let verification: Verification;
  if (needsUpdate) verification = "outdated";
  else if (current.status === "passed_automated") verification = hasSignedPass(current) ? "passed" : "unsigned";
  else verification = current.status === "needs_human" ? "needs_human" : "failed";

  if (needsUpdate) {
    reasons.push(
      versionMoved
        ? "The warning has a newer version than the one this design was made for."
        : "The message changed after this design was made. Update the design to the current version.",
    );
  }
  if (verification === "failed") reasons.push("The linked message failed automated checks.");
  if (verification === "needs_human") reasons.push("The linked message needs human review before it counts as checked.");
  if (verification === "unsigned") reasons.push("The server could not sign its result, so the pass cannot be relied on here.");
  if (!placed || !base.messageOnCanvas) reasons.push("The linked message text is not on the design.");
  if (canvasEdited) reasons.push("The message text was edited on the canvas, so it is no longer the text that was checked.");

  const checked = verification === "passed" && !canvasEdited && placed && base.messageOnCanvas;
  const decision = review && link.textHash !== null && review.textHash === link.textHash ? review.decision : "not_reviewed";
  const approved = checked && decision === "approved";
  if (checked && decision === "not_reviewed") reasons.push("No person has reviewed this exact message version yet.");
  if (checked && decision === "rejected") reasons.push("A reviewer rejected this message version.");

  return {
    verification,
    needsUpdate,
    canvasEdited,
    messageOnCanvas: base.messageOnCanvas,
    checked,
    review: decision,
    approved,
    watermark: approved ? "none" : checked ? "not_reviewed" : "not_checked",
    reasons,
  };
}

/** The badge for the design as a whole: one word and one icon, never color alone. */
export function statusBadge(s: DesignStatus): { kind: StatusKind; label: string } {
  if (s.approved) return { kind: "approved", label: "Approved by a reviewer" };
  if (s.needsUpdate) return { kind: "stale", label: "Needs update" };
  if (s.checked) return s.review === "rejected" ? { kind: "rejected", label: "Rejected by a reviewer" } : { kind: "pending", label: "Awaiting human review" };
  switch (s.verification) {
    case "failed":
      return { kind: "fail", label: "Message failed checks" };
    case "needs_human":
      return { kind: "warn", label: "Needs human review" };
    case "loading":
      return { kind: "not_checked", label: "Checking link" };
    default:
      return { kind: "not_checked", label: "Not checked" };
  }
}

/** The server's verdict on the current message, in the product's fixed wording. */
export function verdictBadge(g: GateResult | null, state: LoadState): { kind: StatusKind; label: string } {
  if (state === "loading" || state === "idle") return { kind: "not_checked", label: "Loading" };
  if (!g || state === "error" || isPlaceholderGate(g)) return { kind: "not_checked", label: "No checked draft" };
  if (g.status === "passed_automated") {
    return hasSignedPass(g) ? { kind: "pass", label: COPY.statusLabels.passed_automated } : { kind: "warn", label: "Passed, not signed" };
  }
  return g.status === "failed" ? { kind: "fail", label: "Failed automated checks" } : { kind: "warn", label: COPY.statusLabels.needs_human };
}

/** The line printed on every page and every export. */
export function footerNotice(link: MessageLink | null): string {
  return link?.mode === "demo" ? `${COPY.exportHeader} DEMO DATA: historical replay.` : COPY.exportHeader;
}

/* ---------- values for bound text ---------- */

const ET_TIME = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  hour: "numeric",
  minute: "2-digit",
  month: "short",
  day: "numeric",
  year: "numeric",
});

/** One timestamp format for the whole app: Eastern Time. */
export function formatEt(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const parts = ET_TIME.formatToParts(d);
  const get = (t: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("hour")}:${get("minute")} ${get("dayPeriod")} ET, ${get("month")} ${get("day")}, ${get("year")}`;
}

/** "Bronx [NY], Kings [NY]" -> "Bronx, Kings (NY)" when every place shares one state; otherwise unchanged. */
export function tidyArea(areaDesc: string): string {
  const states = [...areaDesc.matchAll(/\[([A-Z]{2})\]/g)].map((m) => m[1]);
  const unique = [...new Set(states)];
  if (unique.length !== 1) return areaDesc;
  return `${areaDesc.replace(/\s*\[[A-Z]{2}\]/g, "")} (${unique[0]})`;
}

export interface BindingContext {
  alert: Pick<AlertDetail, "event" | "areaDesc" | "expires" | "senderName" | "sourceText"> | null;
  language: { name: string; nativeName: string } | null;
  messageText: string | null;
}

export function bindingValues(ctx: BindingContext): Partial<Record<Binding, string | null>> {
  const a = ctx.alert;
  const until = formatEt(a?.expires);
  return {
    message: ctx.messageText,
    source: a ? (a.sourceText.weaLong ?? a.sourceText.composeSource) : null,
    event: a?.event ?? null,
    area: a ? tidyArea(a.areaDesc) : null,
    expires: until ? `Until ${until}` : null,
    sender: a?.senderName ?? null,
    language: ctx.language ? (ctx.language.nativeName && ctx.language.nativeName !== ctx.language.name ? `${ctx.language.nativeName} · ${ctx.language.name}` : ctx.language.name) : null,
  };
}

/* ---------- choosing a message ---------- */

/**
 * The Hurricane Ida replay ships precomputed drafts for these languages. Which of them pass is NOT
 * written anywhere in the client: the verdict always comes from the server's result.
 */
export const DEMO_DRAFT_LANGUAGES = ["bn", "vi"] as const;

export interface MessageCandidate {
  languageCode: string;
  format: Format;
  gate: GateResult | null;
}

/** First signed pass, else first draft needing human review, else the first draft that exists. */
export function pickDefaultCandidate<T extends MessageCandidate>(candidates: T[]): T | null {
  const real = candidates.filter((c) => c.gate && !isPlaceholderGate(c.gate));
  return real.find((c) => hasSignedPass(c.gate)) ?? real.find((c) => c.gate?.status === "needs_human") ?? real[0] ?? null;
}

export const FORMAT_LABEL: Record<Format, string> = {
  wea360: "Phone alert 360",
  wea90: "Phone alert 90",
  sms: "SMS",
  radio: "Radio script",
  flyer: "Flyer text",
};

export function shortHash(hash: string | null | undefined): string {
  return hash ? hash.slice(0, 12) : "none";
}
