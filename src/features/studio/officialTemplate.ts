import type { AlertSummary, LanguageConfig } from "@/contracts";
import { fillTemplate, findTemplate, type FccTemplate } from "@/core/fcc/fill";
import { normalize, tokenize } from "@/core/gate/text";

/** "11:30 PM EDT" in New York time, the zone the demo and the harness use. */
export function etTime(iso: string): string {
  return new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/New_York", timeZoneName: "short" }).format(new Date(iso));
}

/**
 * The official FCC human translation for this alert type and language, with its slots filled from the alert
 * (spec B-017). Null when the FCC has no template for this pair (flagged rows, such as the Spanish Tornado
 * Warning that is missing from the FCC file, are never returned by findTemplate). An alert with no expiry
 * keeps [TIME] visible rather than inventing one.
 */
export function officialTranslation(
  templates: FccTemplate[],
  alert: Pick<AlertSummary, "alertTypeKey" | "senderName" | "areaDesc" | "expires">,
  languageCode: string,
): { template: FccTemplate; text: string } | null {
  if (!alert.alertTypeKey) return null;
  const template = findTemplate(templates, alert.alertTypeKey, languageCode);
  if (!template) return null;
  const text = fillTemplate(template.text, {
    "SENDING AGENCY": alert.senderName,
    LOCATION: alert.areaDesc,
    TIME: alert.expires ? etTime(alert.expires) : undefined,
  });
  return { template, text };
}

/**
 * Share of the official translation's distinct words that also appear in the candidate (whole tokens after
 * the gate's normalization, never substrings). A rough reading aid, not a check: different wording can be correct.
 */
export function wordOverlap(official: string, candidate: string, language: LanguageConfig | null): { shared: number; total: number; share: number | null } {
  const off = new Set(tokenize(normalize(official, language)));
  const cand = new Set(tokenize(normalize(candidate, language)));
  let shared = 0;
  for (const w of off) if (cand.has(w)) shared += 1;
  return { shared, total: off.size, share: off.size === 0 ? null : shared / off.size };
}
