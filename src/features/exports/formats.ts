// More exports (planned item "More exports"): email, web banner and social post, derived on the client from a
// REAL server export (ExportResult with ok: true and a real verification record). The server's export semantics
// are unchanged; these formats only re-package the exact text the server returned in its record.
import { COPY, type ExportResult } from "@/contracts";
import { graphemes } from "@/core/limits";
import { exportView } from "@/features/export/logic";

export interface MoreExportSource {
  /** The exact text the server checked and returned in the verification record. */
  text: string;
  languageCode: string;
  languageName: string;
  alertId: string;
  event: string;
  /** http(s) link to the alert's source, or null when the alert has no usable link. */
  sourceUrl: string | null;
  textHash: string;
  checkedAt: string;
}

export interface FormatLimit {
  limit: number;
  unit: "characters";
  note: string;
}

/** Every limit here is our own choice; none is a platform's published limit (none is sourced in content/). */
export const MORE_EXPORT_LIMITS = {
  emailSubject: { limit: 120, unit: "characters", note: "Our choice: a subject short enough to read in an inbox list." },
  email: { limit: 3000, unit: "characters", note: "Our choice: a short plain-text email body." },
  banner: { limit: 800, unit: "characters", note: "Our choice: visible banner text short enough for the top of a web page." },
  social: {
    limit: 700,
    unit: "characters",
    note: "Our choice, not any platform's limit: long enough for the header, the full checked text and the source link. Platforms set their own limits; check yours before posting.",
  },
} as const satisfies Record<string, FormatLimit>;

export interface Measured {
  count: number;
  limit: number;
  fits: boolean;
}

function measure(text: string, limit: number): Measured {
  const count = graphemes(text).length;
  return { count, limit, fits: count <= limit };
}

/** Only http(s) links are used; anything else is treated as no link. */
export function safeUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

/**
 * The source for the extra formats, or null when nothing may be offered: the server must have returned a ready
 * export (same rules as the main export view) whose record text is exactly the text on screen.
 */
export function moreExportSource(
  result: ExportResult,
  candidateText: string,
  alert: { event: string; sourceUrl: string } | null,
  languageName: string,
): MoreExportSource | null {
  if (exportView(result).kind !== "ready" || !result.record) return null;
  const r = result.record;
  if (r.text !== candidateText || !r.alertId) return null;
  return {
    text: r.text,
    languageCode: r.languageCode,
    languageName,
    alertId: r.alertId,
    event: alert?.event ?? "Weather alert",
    sourceUrl: safeUrl(alert?.sourceUrl),
    textHash: r.textHash,
    checkedAt: r.checkedAt,
  };
}

const sourceLine = (s: MoreExportSource) => (s.sourceUrl ? `Source alert: ${s.sourceUrl}` : "Source alert: no link available for this alert.");

export interface EmailExport {
  subject: string;
  body: string;
  subjectMeasure: Measured;
  bodyMeasure: Measured;
  fits: boolean;
}

export function buildEmail(s: MoreExportSource): EmailExport {
  const subject = `UNOFFICIAL DRAFT: ${s.event} (${s.languageName}), checked text from ${COPY.productName}`;
  const body = [
    COPY.exportHeader,
    "",
    s.text,
    "",
    sourceLine(s),
    `Verification hash: ${s.textHash}. Checked: ${s.checkedAt}.`,
    "",
    COPY.neverSends,
  ].join("\n");
  const subjectMeasure = measure(subject, MORE_EXPORT_LIMITS.emailSubject.limit);
  const bodyMeasure = measure(body, MORE_EXPORT_LIMITS.email.limit);
  return { subject, body, subjectMeasure, bodyMeasure, fits: subjectMeasure.fits && bodyMeasure.fits };
}

function base64Utf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

const isAscii = (s: string) => /^[\x20-\x7e]*$/.test(s);

/** An unsent draft .eml (RFC 5322 + MIME, UTF-8 body in base64). It has no recipient and is never sent by us. */
export function buildEml(email: EmailExport): string {
  const subject = isAscii(email.subject) ? email.subject : `=?UTF-8?B?${base64Utf8(email.subject)}?=`;
  const body = base64Utf8(email.body.replace(/\r?\n/g, "\r\n")).replace(/.{1,76}/g, "$&\r\n");
  return [
    `Subject: ${subject}`,
    "X-Unsent: 1",
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    body,
  ].join("\r\n");
}

export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

export interface BannerExport {
  html: string;
  visibleText: string;
  measure: Measured;
}

/** A self-contained HTML snippet with inline styles. Every value is escaped; the text keeps its lang attribute. */
export function buildBanner(s: MoreExportSource): BannerExport {
  const link = s.sourceUrl
    ? `<a href="${escapeHtml(s.sourceUrl)}" style="color:#0b4f8a;">Source alert</a>`
    : `<span>Source alert: no link available for this alert.</span>`;
  const html = [
    `<aside role="note" aria-label="Unofficial draft alert text" style="border:3px solid #b42318;background:#fffbeb;color:#111;padding:12px 16px;font-family:system-ui,sans-serif;line-height:1.5;">`,
    `  <p style="margin:0 0 8px;font-weight:700;font-size:14px;">${escapeHtml(COPY.exportHeader)}</p>`,
    `  <p lang="${escapeHtml(s.languageCode)}" dir="auto" style="margin:0 0 8px;font-size:18px;">${escapeHtml(s.text)}</p>`,
    `  <p style="margin:0;font-size:13px;">${link}</p>`,
    `</aside>`,
  ].join("\n");
  const visibleText = [COPY.exportHeader, s.text, s.sourceUrl ? "Source alert" : "Source alert: no link available for this alert."].join("\n");
  return { html, visibleText, measure: measure(visibleText, MORE_EXPORT_LIMITS.banner.limit) };
}

export interface SocialExport {
  text: string;
  measure: Measured;
}

/** Header, the full checked text and the source link. Never shortened: if it does not fit, it is not offered. */
export function buildSocial(s: MoreExportSource): SocialExport {
  const text = [COPY.exportHeader, "", s.text, "", sourceLine(s)].join("\n");
  return { text, measure: measure(text, MORE_EXPORT_LIMITS.social.limit) };
}

/** `lastmile-<alert>-<lang>-<kind>.<ext>`, matching the main export's filename style. */
export function moreExportFilename(alertId: string, lang: string, kind: "email" | "banner" | "social", ext: "eml" | "html" | "txt"): string {
  const safe = (x: string) => x.replace(/[^A-Za-z0-9._-]+/g, "_");
  return `lastmile-${safe(alertId)}-${safe(lang)}-${kind}.${ext}`;
}
