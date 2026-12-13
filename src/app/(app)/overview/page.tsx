import type { Metadata } from "next";
import { OverviewView, type MetricsHeadline } from "@/features/overview/OverviewView";
import { loadMetrics, readContent } from "@/features/honesty/loadMetrics";
import { measuredLanguages, rateSentence } from "@/features/honesty/metricsView";
import { loadDemoMessages } from "@/features/overview/loadDemoMessages";
import { operationsSummary } from "@/features/overview/operations";
import { getLanguageConfig } from "@/core/languages";

export const metadata: Metadata = { title: "Overview" };
export const dynamic = "force-dynamic";

export default function OverviewPage() {
  const { metrics } = loadMetrics();
  const headlines: MetricsHeadline[] = measuredLanguages(metrics).map((l) => ({
    languageName: getLanguageConfig(l.languageCode)?.name ?? l.languageCode,
    caught: rateSentence("Caught", "seeded errors", l.corrupted.overall.fullGate) ?? "Not yet measured.",
    falseAlarms: rateSentence("Wrongly blocked", "clean translations", l.clean.falseAlarms.fullGate),
  }));
  // Replay drafts as the server checks them right now: rule checks re-run, tokens re-signed (same path as /api/compose).
  const demo = loadDemoMessages();
  return <OverviewView messages={demo.messages} messagesProblem={demo.problem} metrics={headlines} operations={operationsSummary(readContent("copy/operations.md"))} />;
}
