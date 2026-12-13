import type { Metadata } from "next";
import { PageBody } from "@/components/common/Page";
import { getLanguageConfig } from "@/core/languages";
import { loadMetrics } from "@/features/honesty/loadMetrics";
import { ScoreboardView } from "@/features/scoreboard/ScoreboardView";
import { loadAllHarnessCases } from "@/features/scoreboard/loadHarness";
import { buildScoreboard } from "@/features/scoreboard/scoreboard";

export const metadata: Metadata = { title: "Translator scoreboard" };
export const dynamic = "force-dynamic";

export default function ScoreboardPage() {
  const { metrics, problem } = loadMetrics();
  const languageName = (code: string) => getLanguageConfig(code)?.name ?? code;
  const board = buildScoreboard(metrics, loadAllHarnessCases().byLanguage, languageName);
  return (
    <PageBody>
      <ScoreboardView board={board} metricsProblem={problem} languageName={languageName} />
    </PageBody>
  );
}
