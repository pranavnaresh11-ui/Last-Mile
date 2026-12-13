import { COPY, type AlertCurrency, type ExportResult, type Format } from "@/contracts";

/** `lastmile-<alert>-<lang>-<format>.txt` (spec 16.5.4), with unsafe filename characters replaced. */
export function exportFilename(alertId: string, lang: string, format: Format, ext: "txt" | "json"): string {
  const safe = (s: string) => s.replace(/[^A-Za-z0-9._-]+/g, "_");
  const base = `lastmile-${safe(alertId)}-${safe(lang)}-${format}`;
  return ext === "txt" ? `${base}.txt` : `${base}-verification.json`;
}

export const NOTE_MAX = 500;

export type ExportView = { kind: "blocked"; reason: string } | { kind: "ready"; body: string };

/**
 * What the panel may show. A refusal shows the server's reason (13.3 order) in red with nothing to copy.
 * An `ok` result is shown exactly as the server returned it, and only when it starts with the required header
 * (AGENTS.md) and carries a real verification record (a hash of all zeros is sample data, never a real export).
 */
export function exportView(r: ExportResult): ExportView {
  if (!r.ok) return { kind: "blocked", reason: r.blockedReason ?? r.currency.reason ?? "Export was blocked." };
  if (!r.record || /^0+$/.test(r.record.textHash)) {
    return { kind: "blocked", reason: "The server's export had no real verification record, so it is not shown." };
  }
  if (!r.body.startsWith(COPY.exportHeader)) {
    return { kind: "blocked", reason: "The server's export did not start with the required unofficial-draft header, so it is not shown." };
  }
  return { kind: "ready", body: r.body };
}

export type CurrencyTone = "pass" | "neutral" | "warning" | "severity" | "simulation";

export interface CurrencyBanner {
  tone: CurrencyTone;
  title: string;
  reason: string;
  /** Mirrors 13.3 step 6: only `current` and `demo` may export. The server still decides. */
  exportable: boolean;
}

/** Banner for the UpdateLock result (spec 13.2). Reason text is always the server's. */
export function currencyBanner(c: AlertCurrency): CurrencyBanner {
  const reason = c.replacedBy ? `${c.reason} Newer message: ${c.replacedBy}` : c.reason;
  switch (c.status) {
    case "current":
      return { tone: "pass", title: "Alert still current", reason, exportable: true };
    case "demo":
      return { tone: "neutral", title: "Historical replay", reason, exportable: true };
    case "updated":
      return { tone: "warning", title: "Alert updated: export blocked", reason, exportable: false };
    case "cancelled":
      return { tone: "severity", title: "Alert cancelled: export blocked", reason, exportable: false };
    case "expired":
      return { tone: "severity", title: "Alert expired: export blocked", reason, exportable: false };
    case "unknown":
      return { tone: "warning", title: "Alert status unknown: export blocked", reason, exportable: false };
    case "simulated_cancelled":
      return { tone: "simulation", title: "Simulated cancellation: export blocked", reason, exportable: false };
    case "simulated_updated":
      return { tone: "simulation", title: "Simulated update: export blocked", reason, exportable: false };
  }
}
