import { getLanguageConfig } from "@/core/languages";
import { HonestyView } from "@/features/honesty/HonestyView";
import { loadMetrics, readContent } from "@/features/honesty/loadMetrics";

export const dynamic = "force-dynamic";

export const metadata = { title: "Honesty Center · Last Mile" };

export default function HonestyCenterPage() {
  const { metrics, problem } = loadMetrics();
  return (
    <HonestyView
      metrics={metrics}
      metricsProblem={problem}
      languageName={(code) => getLanguageConfig(code)?.name ?? code}
      method={readContent("copy/method.md")}
      competitors={readContent("copy/competitors.md")}
      sources={readContent("SOURCES.md")}
    />
  );
}
