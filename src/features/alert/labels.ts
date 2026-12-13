import type { ImpactResult, LanguageEstimate } from "@/contracts";

/** Plain-language description of how the Census numbers were built (contract v2 adds the PUMA split). */
export function tableUsedLabel(table: ImpactResult["tableUsed"]): string {
  switch (table) {
    case "B16001":
      return "Census table B16001 (detailed languages), used directly.";
    case "C16001":
      return "Census table C16001 (broad language groups only).";
    case "C16001+B16001_county_split":
      return "Detailed languages split from broad Census groups using county-level shares (an approximation).";
    case "C16001+B16001_puma_split":
      return "Detailed languages split from broad Census groups using PUMA-level shares (an approximation).";
    default:
      return String(table);
  }
}

export function splitMethodLabel(m: LanguageEstimate["splitMethod"]): string | null {
  if (m === "direct") return null;
  if (m === "puma_share_split") return "split by PUMA shares";
  if (m === "county_share_split") return "split by county shares";
  return String(m);
}

/** "36.8%" — one decimal, never rounded up past what was measured. */
export function percent(share: number | null): string | null {
  if (share === null || !Number.isFinite(share)) return null;
  return `${(Math.floor(share * 1000) / 10).toFixed(1)}%`;
}

export type LanguageFlag = "phone_alerts" | "fcc_template" | "no_template";

export function languageFlag(l: Pick<LanguageEstimate, "coveredByCurrentPhoneAlerts" | "fccTemplateLanguage">): LanguageFlag {
  if (l.coveredByCurrentPhoneAlerts) return "phone_alerts";
  if (l.fccTemplateLanguage) return "fcc_template";
  return "no_template";
}

export const FLAG_TEXT: Record<LanguageFlag, string> = {
  phone_alerts: "Carried by phone alerts",
  fcc_template: "FCC template from June 2028",
  no_template: "No FCC template",
};

/**
 * Support status until the test lab (B-009/B-010) measures it. Honest by construction:
 * a sourced word list is not a test result, so nothing here says "tested".
 */
export function provisionalSupport(supported: boolean): { label: string; detail: string } {
  return supported
    ? { label: "Word lists sourced, not yet measured", detail: "Sourced negation words, directions and glossary exist. The test lab has not measured this language yet." }
    : { label: "Not supported yet", detail: "No sourced word lists for this language, so Last Mile cannot check it." };
}

/** Modes accepted from the URL; demo ids always use demo data. */
export function resolveMode(id: string, raw: string | undefined): "live" | "demo" {
  if (id.startsWith("demo-")) return "demo";
  return raw === "demo" ? "demo" : "live";
}
