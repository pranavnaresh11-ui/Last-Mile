import { GapSummarySchema } from "@/contracts";
import { getLiveGapSummary } from "@/core/geo/liveGap";
import { UpstreamError } from "@/core/nws/client";
import { apiError, validatedJson } from "@/core/util/apiResponse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** A-014: language-access gap inside current active WEA-type NWS alerts. Cached 10 minutes in memory. */
export async function GET() {
  try {
    return validatedJson(GapSummarySchema, await getLiveGapSummary());
  } catch (err) {
    if (err instanceof UpstreamError) {
      return apiError("upstream_unavailable", "The National Weather Service could not be reached and no cached copy is available.", 503);
    }
    throw err;
  }
}
