import { HealthResponseSchema, CONTRACT_VERSION } from "@/contracts";
import healthFixture from "@/contracts/fixtures/health.json";
import { loadCensusMeta } from "@/core/geo/loadTracts";
import { contentWarnings } from "@/core/languages";
import { validatedJson } from "@/core/util/apiResponse";
import { createLlmClientFromEnv, liveGenerationEnabled, modelChecksEnabled, sharedBudget } from "@/core/llm";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const client = createLlmClientFromEnv();
  const hasModel = client !== null;
  return validatedJson(HealthResponseSchema, {
    ...healthFixture,
    modelChecksAvailable: hasModel && modelChecksEnabled(),
    liveGenerationEnabled: hasModel && liveGenerationEnabled(),
    budget: { modelCallsRemainingToday: hasModel ? sharedBudget().remainingToday() : null },
    contractVersion: CONTRACT_VERSION,
    buildSha: process.env.VERCEL_GIT_COMMIT_SHA || "local",
    dataVintage: loadCensusMeta()?.dataVintage ?? null,
    contentWarnings: contentWarnings(),
    models: { generator: client?.generatorModel ?? null, verifier: client?.verifierModel ?? null },
    stubs: true,
  });
}
