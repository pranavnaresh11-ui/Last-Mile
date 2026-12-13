import { getLanguageConfig } from "@/core/languages";
import { HonestyView } from "@/features/honesty/HonestyView";
import { loadCases, loadMetrics, readContent } from "@/features/honesty/loadMetrics";
import { falseAlarmSplit, measuredLanguages } from "@/features/honesty/metricsView";

export const dynamic = "force-dynamic";

export const metadata = { title: "Honesty Center · Last Mile" };

export default function HonestyCenterPage() {
  const { metrics, problem } = loadMetrics();
  const falseAlarmSplits = Object.fromEntries(measuredLanguages(metrics).map((l) => [l.languageCode, falseAlarmSplit(l, loadCases(l.languageCode))]));
  return (
    <HonestyView
      metrics={metrics}
      metricsProblem={problem}
      falseAlarmSplits={falseAlarmSplits}
      languageName={(code) => getLanguageConfig(code)?.name ?? code}
      method={readContent("copy/method.md")}
      competitors={readContent("copy/competitors.md")}
      sources={readContent("SOURCES.md")}
    />
  );
}
