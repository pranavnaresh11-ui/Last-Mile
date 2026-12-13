import { OverviewView, type MetricsHeadline } from "@/features/overview/OverviewView";
import { loadMetrics, readContent } from "@/features/honesty/loadMetrics";
import { measuredLanguages, rateSentence } from "@/features/honesty/metricsView";
import { operationsSummary } from "@/features/overview/operations";
import { getLanguageConfig, listLanguageInfos } from "@/core/languages";

export const dynamic = "force-dynamic";

export default function Home() {
  const { metrics } = loadMetrics();
  const headlines: MetricsHeadline[] = measuredLanguages(metrics).map((l) => ({
    languageName: getLanguageConfig(l.languageCode)?.name ?? l.languageCode,
    caught: rateSentence("Caught", "seeded errors", l.corrupted.overall.fullGate) ?? "Not yet measured.",
    falseAlarms: rateSentence("Wrongly blocked", "clean translations", l.clean.falseAlarms.fullGate),
  }));
  // Every other language, honestly labeled: none of them has test-lab numbers yet.
  const measured = new Set(measuredLanguages(metrics).map((l) => l.languageCode));
  const rest = listLanguageInfos().filter((l) => !measured.has(l.code));
  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);
  const notMeasured = {
    sourced: rest.filter((l) => l.negationMarkers.sourced > 0).sort(byName).map((l) => l.name),
    partial: rest.filter((l) => l.negationMarkers.sourced === 0).sort(byName).map((l) => l.name),
  };
  return <OverviewView metrics={headlines} notMeasured={notMeasured} operations={operationsSummary(readContent("copy/operations.md"))} />;
}
