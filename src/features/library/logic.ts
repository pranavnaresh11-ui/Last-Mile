// Preparedness library (planned item "Preparedness library"). Pure and isomorphic: the page reads
// data/fcc/templates.json on the server and hands plain rows to the client. Nothing here invents text.
import { FCC_LANGUAGE_TO_CODE, type FccTemplate } from "@/core/fcc/fill";
import { graphemes } from "@/core/limits";

export interface LibraryEntry {
  /** `${alertTypeKey}:${language}` */
  id: string;
  alertTypeKey: string;
  fccTitle: string;
  /** FCC template language, e.g. "vi", "zh-Hant". */
  language: string;
  languageName: string;
  text: string;
  /** User-perceived characters of the template with its bracketed slots still in place. */
  graphemes: number;
  /** Set when the FCC row is wrong for its label (data/fcc/summary.json). Shown, never hidden. */
  sourceIssue: string | null;
}

export interface HazardOption {
  key: string;
  title: string;
}

export interface LanguageOption {
  code: string;
  name: string;
}

/** Right-to-left FCC template languages (Arabic). */
const RTL = new Set(["ar"]);
export const textDir = (language: string): "rtl" | "ltr" => (RTL.has(language) ? "rtl" : "ltr");

/** English display name from the platform's ICU data (no hand-typed list). Falls back to the code. */
export function languageName(code: string): string {
  try {
    return new Intl.DisplayNames(["en"], { type: "language" }).of(code) ?? code;
  } catch {
    return code;
  }
}

export function toLibraryEntries(templates: FccTemplate[]): LibraryEntry[] {
  return templates.map((t) => ({
    id: `${t.alertTypeKey}:${t.language}`,
    alertTypeKey: t.alertTypeKey,
    fccTitle: t.fccTitle,
    language: t.language,
    languageName: languageName(t.language),
    text: t.text,
    graphemes: graphemes(t.text).length,
    sourceIssue: t.sourceIssue ?? null,
  }));
}

/** Hazards in the order the FCC file lists them. */
export function hazardOptions(entries: Pick<LibraryEntry, "alertTypeKey" | "fccTitle">[]): HazardOption[] {
  const seen = new Map<string, string>();
  for (const e of entries) if (!seen.has(e.alertTypeKey)) seen.set(e.alertTypeKey, e.fccTitle);
  return [...seen].map(([key, title]) => ({ key, title }));
}

/** Languages in the order the FCC file lists them (English first). */
export function languageOptions(entries: Pick<LibraryEntry, "language" | "languageName">[]): LanguageOption[] {
  const seen = new Map<string, string>();
  for (const e of entries) if (!seen.has(e.language)) seen.set(e.language, e.languageName);
  return [...seen].map(([code, name]) => ({ code, name }));
}

export const ALL = "all";

export function filterEntries<T extends Pick<LibraryEntry, "alertTypeKey" | "language" | "text" | "fccTitle">>(
  entries: T[],
  f: { hazard: string; language: string; query?: string },
): T[] {
  const q = f.query?.trim().toLocaleLowerCase() ?? "";
  return entries.filter(
    (e) =>
      (f.hazard === ALL || e.alertTypeKey === f.hazard) &&
      (f.language === ALL || e.language === f.language) &&
      (!q || e.text.toLocaleLowerCase().includes(q) || e.fccTitle.toLocaleLowerCase().includes(q)),
  );
}

/**
 * The Preparedness Mode link for a library entry. Preparedness Mode translates from English, so it opens
 * with the English template of the same hazard; the language is preselected only when Last Mile can check it.
 */
export function prepareHref(alertTypeKey: string, language: string, supportedCodes: readonly string[]): string {
  const params = new URLSearchParams({ template: alertTypeKey });
  const code = FCC_LANGUAGE_TO_CODE[language] ?? language;
  if (code !== "en" && supportedCodes.includes(code)) params.set("lang", code);
  return `/prepare?${params.toString()}`;
}

/** What Preparedness Mode receives when opened from the library. */
export interface PrepareFill {
  key: string;
  title: string;
  /** English FCC template text (slots still bracketed). */
  text: string;
  /** App language code to preselect, only when Last Mile supports it. */
  lang: string | null;
}

const first = (v: string | string[] | undefined): string | undefined => (Array.isArray(v) ? v[0] : v);

/** Reads `?template=&lang=` safely: unknown keys and unsupported languages are ignored. */
export function prefillFromParams(
  params: Record<string, string | string[] | undefined>,
  englishTemplates: Pick<FccTemplate, "alertTypeKey" | "fccTitle" | "text" | "language" | "sourceIssue">[],
  supportedCodes: readonly string[],
): PrepareFill | null {
  const key = first(params.template);
  if (!key) return null;
  const en = englishTemplates.find((t) => t.alertTypeKey === key && t.language === "en" && !t.sourceIssue);
  if (!en) return null;
  const lang = first(params.lang);
  return { key, title: en.fccTitle, text: en.text, lang: lang && supportedCodes.includes(lang) ? lang : null };
}
