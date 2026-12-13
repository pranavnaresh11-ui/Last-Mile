import "server-only";
import { loadFccTemplates, type FccTemplate } from "@/core/fcc";
import { getGlossary, listLanguageInfos } from "@/core/languages";
import { termsFromGlossaries, type SourceGuardTerm } from "./logic";

export interface SourceGuardData {
  terms: SourceGuardTerm[];
  /** FCC English templates (the default short text when an alert has no phone-alert text of its own). */
  enTemplates: FccTemplate[];
}

/** Read on the server (fs): sourced English glossary triggers of every configured language, and the FCC English templates. */
export function loadSourceGuardData(): SourceGuardData {
  const terms = termsFromGlossaries(listLanguageInfos().map((i) => getGlossary(i.code)));
  const enTemplates = loadFccTemplates().filter((t) => t.language === "en" && !t.sourceIssue);
  return { terms, enTemplates };
}
