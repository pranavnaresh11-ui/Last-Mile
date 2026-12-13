import type { Metadata } from "next";
import type { Glossary, LanguageConfig } from "@/contracts";
import { getGlossary, getLanguageConfig, listLanguageInfos } from "@/core/languages";
import { CheckWorkspace } from "@/features/translate/CheckWorkspace";

export const metadata: Metadata = { title: "Check any translation" };
export const dynamic = "force-dynamic";

/** Translation & Verification, "check any translation" mode (the old /check page redirects here). */
export default function CheckAnyTranslationPage() {
  // Sourced word lists are read on the server and handed to the client for the "plant an error" buttons.
  const content: Record<string, { config: LanguageConfig | null; glossary: Glossary | null }> = {};
  for (const info of listLanguageInfos()) content[info.code] = { config: getLanguageConfig(info.code), glossary: getGlossary(info.code) };
  return <CheckWorkspace content={content} />;
}
