import type { Metadata } from "next";
import { loadFccTemplates } from "@/core/fcc";
import { HAZARDS } from "@/features/prepare/config";
import type { ScenarioTemplates } from "@/features/prepare/logic";
import { PrepareView } from "@/features/prepare/PrepareView";

export const metadata: Metadata = { title: "Preparedness" };

export default function PreparednessModePage() {
  // Official FCC templates (English and available translations) are read on the server and handed to the client.
  const all = loadFccTemplates();
  const hazardSet = new Set<string>(HAZARDS.map((h) => h.key));
  const templates: ScenarioTemplates = {};
  for (const row of all) {
    if (!hazardSet.has(row.alertTypeKey)) continue;
    const text = row.text.trim();
    if (!text) continue;
    templates[row.alertTypeKey] ??= {};
    templates[row.alertTypeKey]![row.language] = text;
  }
  return <PrepareView templates={templates} />;
}
