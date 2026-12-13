import type { Metadata } from "next";
import { findTemplate, loadFccTemplates } from "@/core/fcc";
import { listLanguageInfos } from "@/core/languages";
import { prefillFromParams } from "@/features/library/logic";
import { SAMPLE_ALERT_TYPES, type SampleAlertTypeKey } from "@/features/prepare/config";
import { PrepareView } from "@/features/prepare/PrepareView";

export const metadata: Metadata = { title: "Preparedness Mode · Last Mile" };

export default async function PreparednessModePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  // English FCC template texts are read on the server and handed to the client.
  const all = loadFccTemplates();
  const templates = Object.fromEntries(
    SAMPLE_ALERT_TYPES.map((t) => [t.key, findTemplate(all, t.key, "en")?.text ?? null]),
  ) as Record<SampleAlertTypeKey, string | null>;
  // Opened from the preparedness library: ?template=<alert type>&lang=<code>.
  const prefill = prefillFromParams(await searchParams, all, listLanguageInfos().map((l) => l.code));
  return <PrepareView key={prefill ? `${prefill.key}:${prefill.lang ?? ""}` : "default"} templates={templates} prefill={prefill} />;
}
