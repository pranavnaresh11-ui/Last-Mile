import type { Metadata } from "next";
import { PageBody } from "@/components/common/Page";
import { findTemplate, loadFccTemplates } from "@/core/fcc";
import { SAMPLE_ALERT_TYPES, type SampleAlertTypeKey } from "@/features/prepare/config";
import { PrepareView } from "@/features/prepare/PrepareView";

export const metadata: Metadata = { title: "Preparedness" };

export default function PreparednessModePage() {
  // English FCC template texts are read on the server and handed to the client.
  const all = loadFccTemplates();
  const templates = Object.fromEntries(
    SAMPLE_ALERT_TYPES.map((t) => [t.key, findTemplate(all, t.key, "en")?.text ?? null]),
  ) as Record<SampleAlertTypeKey, string | null>;
  return (
    <PageBody>
      <PrepareView templates={templates} />
    </PageBody>
  );
}
