import type { Metadata } from "next";
import { AnalyticsView } from "@/features/analytics/AnalyticsView";
import { parseTab } from "@/features/analytics/tabs";
import { loadLab } from "@/features/analytics/loadLab";
import { readContent } from "@/features/honesty/loadMetrics";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Analytics & Testing" };

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<{ tab?: string | string[] }> }) {
  const { tab } = await searchParams;
  return (
    <AnalyticsView
      lab={loadLab()}
      content={{ method: readContent("copy/method.md"), competitors: readContent("copy/competitors.md"), sources: readContent("SOURCES.md") }}
      initialTab={parseTab(tab)}
    />
  );
}
