import type { Metadata } from "next";
import { PageBody } from "@/components/common/Page";
import type { Glossary, LanguageConfig } from "@/contracts";
import { FCC_LANGUAGE_TO_CODE, loadFccTemplates } from "@/core/fcc";
import { getGlossary, getLanguageConfig, listLanguageInfos } from "@/core/languages";
import { resolveMode } from "@/features/alert/labels";
import { parseFormat } from "@/features/studio/logic";
import { StudioView } from "@/features/studio/StudioView";
import { loadSupportBadges } from "@/features/support/loadSupport";

export const metadata: Metadata = { title: "Translation & Verification" };
export const dynamic = "force-dynamic";

export default async function TranslatePage({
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
  const infos = listLanguageInfos();
  for (const info of infos) content[info.code] = { config: getLanguageConfig(info.code), glossary: getGlossary(info.code) };
  // Official FCC templates for the supported languages only (B-017); flagged rows are skipped by findTemplate.
  const codes = new Set(infos.map((i) => i.code));
  const fccTemplates = loadFccTemplates().filter((t) => codes.has(FCC_LANGUAGE_TO_CODE[t.language] ?? t.language));
  return (
    <PageBody>
      <StudioView id={id} mode={resolveMode(id, mode)} lang={lang ?? null} format={parseFormat(format)} content={content} support={loadSupportBadges()} fccTemplates={fccTemplates} />
    </PageBody>
  );
}
