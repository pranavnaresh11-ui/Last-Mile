import { CONTRACT_VERSION, GapSummarySchema } from "@/contracts";
import { validatedJson } from "@/core/util/apiResponse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return validatedJson(GapSummarySchema, {
    contractVersion: CONTRACT_VERSION,
    computedAt: new Date().toISOString(),
    activeAlertsConsidered: 1,
    alertsWithImpact: 1,
    lepOtherThanSpanish: { estimate: 26000, moe: 2110, low: 23890, high: 28110 },
    lepNoFccTemplate: { estimate: 7500, moe: 920, low: 6580, high: 8420 },
    level: "tract",
    note: "STUB: fixture data",
  });
}
