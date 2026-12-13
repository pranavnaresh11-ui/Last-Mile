import { COPY, type ExportResult, type Format } from "@/contracts";

/** `lastmile-<alert>-<lang>-<format>.txt` (spec 16.5.4), with unsafe filename characters replaced. */
export function exportFilename(alertId: string, lang: string, format: Format, ext: "txt" | "json"): string {
  const safe = (s: string) => s.replace(/[^A-Za-z0-9._-]+/g, "_");
  const base = `lastmile-${safe(alertId)}-${safe(lang)}-${format}`;
  return ext === "txt" ? `${base}.txt` : `${base}-verification.json`;
}

export const NOTE_MAX = 500;

/**
 * The API stub (A-001) answers every export with a fixture whose hash is all zeros and whose text starts "STUB:".
 * That is not a real export, so the panel must never offer it for copying.
 */
export function isPlaceholderExport(r: Pick<ExportResult, "body" | "record">): boolean {
  if (r.record && /^0+$/.test(r.record.textHash)) return true;
  return r.body.includes("STUB:");
}

export type ExportView =
  | { kind: "blocked"; reason: string }
  | { kind: "placeholder" }
  | { kind: "ready"; body: string };

/**
 * What the panel may show. The body is shown exactly as the server returned it, and only when it starts with
 * the required header (AGENTS.md: every exported block starts with COPY.exportHeader).
 */
export function exportView(r: ExportResult): ExportView {
  if (!r.ok) return { kind: "blocked", reason: r.blockedReason ?? r.currency.reason ?? "Export was blocked." };
  if (isPlaceholderExport(r)) return { kind: "placeholder" };
  if (!r.body.startsWith(COPY.exportHeader)) {
    return { kind: "blocked", reason: "The server's export did not start with the required unofficial-draft header, so it is not shown." };
  }
  return { kind: "ready", body: r.body };
}
