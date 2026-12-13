import type { Metadata } from "next";
import type { Glossary, LanguageConfig } from "@/contracts";
import { getGlossary, getLanguageConfig, listLanguageInfos } from "@/core/languages";
import { resolveMode } from "@/features/alert/labels";
import { parseFormat } from "@/features/studio/logic";
import { StudioView } from "@/features/studio/StudioView";
import { loadSupportBadges } from "@/features/support/loadSupport";

export const metadata: Metadata = { title: "Translation Studio · Last Mile" };
export const dynamic = "force-dynamic";

export default async function StudioPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ mode?: string; lang?: string; format?: string }>;
}) {
  const { id: raw } = await params;
  const { mode, lang, format } = await searchParams;
  const id = decodeURIComponent(raw);
  // Research content is read on the server (fs) and handed to the client; no client fetch of content/.
  const content: Record<string, { config: LanguageConfig | null; glossary: Glossary | null }> = {};
  for (const info of listLanguageInfos()) content[info.code] = { config: getLanguageConfig(info.code), glossary: getGlossary(info.code) };
  return <StudioView id={id} mode={resolveMode(id, mode)} lang={lang ?? null} format={parseFormat(format)} content={content} support={loadSupportBadges()} />;
}
