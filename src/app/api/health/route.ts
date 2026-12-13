import { HealthResponseSchema, CONTRACT_VERSION } from "@/contracts";
import healthFixture from "@/contracts/fixtures/health.json";
import { loadCensusMeta } from "@/core/geo/loadTracts";
import { contentWarnings } from "@/core/languages";
import { validatedJson } from "@/core/util/apiResponse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return validatedJson(HealthResponseSchema, {
    ...healthFixture,
    contractVersion: CONTRACT_VERSION,
    buildSha: process.env.VERCEL_GIT_COMMIT_SHA || "local",
    dataVintage: loadCensusMeta()?.dataVintage ?? null,
    contentWarnings: contentWarnings(),
    stubs: true,
  });
}
