import { HealthResponseSchema, CONTRACT_VERSION } from "@/contracts";
import { DEMO_ALERT_ID } from "@/core/geo/resolve";
import { loadCensusMeta } from "@/core/geo/loadTracts";
import { contentWarnings } from "@/core/languages";
import { apiError, validatedJson } from "@/core/util/apiResponse";
import { createLlmClientFromEnv, liveGenerationEnabled, modelChecksEnabled, sharedBudget } from "@/core/llm";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const client = createLlmClientFromEnv();
    const hasModel = client !== null;
    return validatedJson(HealthResponseSchema, {
      modelChecksAvailable: hasModel && modelChecksEnabled(),
      liveGenerationEnabled: hasModel && liveGenerationEnabled(),
      budget: { modelCallsRemainingToday: hasModel ? sharedBudget().remainingToday() : null },
      contractVersion: CONTRACT_VERSION,
      buildSha: process.env.VERCEL_GIT_COMMIT_SHA || "local",
      dataVintage: loadCensusMeta()?.dataVintage ?? null,
      contentWarnings: contentWarnings(),
      models: { generator: client?.generatorModel ?? null, verifier: client?.verifierModel ?? null },
      demoAlertId: DEMO_ALERT_ID,
      stubs: false, // A-013: every Lane A route is real; fixtures remain only in src/contracts/fixtures for tests
    });
  } catch {
    return apiError("internal", "Health check failed on the server.", 500);
  }
}
