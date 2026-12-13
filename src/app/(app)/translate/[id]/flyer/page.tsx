import type { Metadata } from "next";
import { PageBody } from "@/components/common/Page";
import type { Glossary, LanguageConfig } from "@/contracts";
import { getGlossary, getLanguageConfig, listLanguageInfos } from "@/core/languages";
import { resolveMode } from "@/features/alert/labels";
import { FlyerView } from "@/features/flyer/FlyerView";

export const metadata: Metadata = { title: "Flyer design studio" };
export const dynamic = "force-dynamic";

export default async function FlyerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ mode?: string }> }) {
  const { id: raw } = await params;
  const { mode } = await searchParams;
  const id = decodeURIComponent(raw);
  // Sourced word lists and glossaries are read on the server from content/ (for hazard and action emphasis only).
  const content: Record<string, { config: LanguageConfig | null; glossary: Glossary | null }> = {};
  for (const info of listLanguageInfos()) content[info.code] = { config: getLanguageConfig(info.code), glossary: getGlossary(info.code) };
  return (
    <PageBody>
      <FlyerView id={id} mode={resolveMode(id, mode)} content={content} />
    </PageBody>
  );
}
