import type { Metadata } from "next";
import type { Glossary, LanguageConfig } from "@/contracts";
import { getGlossary, getLanguageConfig, listLanguageInfos } from "@/core/languages";
import { CheckView } from "@/features/check/CheckView";
import { loadSourceGuardData } from "@/features/sourceguard/loadSourceGuard";

export const metadata: Metadata = { title: "Break it · Last Mile" };
export const dynamic = "force-dynamic";

export default function BreakItPage() {
  // Sourced word lists are read on the server and handed to the client for the "plant an error" buttons.
  const content: Record<string, { config: LanguageConfig | null; glossary: Glossary | null }> = {};
  for (const info of listLanguageInfos()) content[info.code] = { config: getLanguageConfig(info.code), glossary: getGlossary(info.code) };
  return <CheckView content={content} sourceGuard={loadSourceGuardData()} />;
}
