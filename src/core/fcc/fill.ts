/**
 * FCC template helpers that are safe in the browser (no fs). Import from "@/core/fcc/fill" in client code.
 */

export interface FccTemplate {
  alertTypeKey: string;
  fccTitle: string;
  language: string;
  text: string;
  slots: string[];
  /** Set when the FCC source row is wrong for its label; such rows are not used as references. */
  sourceIssue?: string;
}

export type FccSlot = "SENDING AGENCY" | "LOCATION" | "TIME" | "URL";

/** FCC template languages (data/fcc/summary.json) -> the app's language codes. Both Chinese scripts map to "zh". */
export const FCC_LANGUAGE_TO_CODE: Record<string, string> = {
  en: "en",
  ar: "ar",
  "zh-Hans": "zh",
  "zh-Hant": "zh",
  fr: "fr",
  de: "de",
  ht: "ht",
  hi: "hi",
  it: "it",
  ko: "ko",
  pt: "pt",
  ru: "ru",
  es: "es",
  tl: "tl",
  vi: "vi",
};

/**
 * The template for an alert type in a language. `language` may be a template language ("zh-Hant")
 * or an app code ("zh", which prefers Simplified). Rows flagged with a sourceIssue are never returned.
 */
export function findTemplate(templates: FccTemplate[], alertTypeKey: string, language: string): FccTemplate | null {
  const usable = templates.filter((t) => t.alertTypeKey === alertTypeKey && !t.sourceIssue);
  const exact = usable.find((t) => t.language === language);
  if (exact) return exact;
  const byCode = usable.filter((t) => FCC_LANGUAGE_TO_CODE[t.language] === language);
  return byCode.find((t) => t.language === "zh-Hans") ?? byCode[0] ?? null;
}

// The FCC file has "[ URL ]" with inner spaces in one row (ht/flash_flood_warning), so allow them.
const SLOT_RE = /\[\s*(SENDING AGENCY|LOCATION|TIME|URL)\s*\]/g;

/**
 * Fill the bracketed slots. Unfilled [SENDING AGENCY], [LOCATION] and [TIME] stay as placeholders
 * (a reader must see them); an unfilled [URL] is removed. Spaces before punctuation and doubled
 * spaces are tidied.
 */
export function fillTemplate(text: string, slots: Partial<Record<FccSlot, string>>): string {
  const filled = text.replace(SLOT_RE, (whole, name: FccSlot) => {
    const v = slots[name]?.trim();
    if (v) return v;
    return name === "URL" ? "" : whole;
  });
  return filled
    .replace(/[ \t ]+([.,;!?。，、])/g, (_m, p: string) => p)
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}
