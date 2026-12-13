import type { Metadata } from "next";
import { resolveMode } from "@/features/alert/labels";
import { parseFormat } from "@/features/studio/logic";
import { StudioView } from "@/features/studio/StudioView";

export const metadata: Metadata = { title: "Translation Studio · Last Mile" };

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
  return <StudioView id={id} mode={resolveMode(id, mode)} lang={lang ?? null} format={parseFormat(format)} />;
}
