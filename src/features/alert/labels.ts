import type { ImpactResult, LanguageEstimate } from "@/contracts";
import { estimateLabel } from "@/components/common/EstimateText";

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

/** Modes accepted from the URL; demo ids always use demo data. */
export function resolveMode(id: string, raw: string | undefined): "live" | "demo" {
  if (id.startsWith("demo-")) return "demo";
  return raw === "demo" ? "demo" : "live";
}

/**
 * Limited-English households (ACS B16002, A-015): one total for the whole area, never per language.
 * When the server could not compute it, it says so in a warning; that warning is shown instead.
 */
export type HouseholdsView =
  | { kind: "total"; limited: string; total: string; note: string }
  | { kind: "unavailable"; warning: string | null };

export function householdsView(impact: Pick<ImpactResult, "households" | "warnings">): HouseholdsView {
  const h = impact.households;
  if (!h) {
    return { kind: "unavailable", warning: impact.warnings.find((w) => /B16002|household/i.test(w)) ?? null };
  }
  return { kind: "total", limited: estimateLabel(h.limitedEnglishHouseholds), total: estimateLabel(h.totalHouseholds), note: h.note };
}
