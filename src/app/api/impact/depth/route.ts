import type { NextRequest } from "next/server";
import { ImpactRequestSchema } from "@/contracts";
import { UpstreamError } from "@/core/nws/client";
import { apiError, validatedJson } from "@/core/util/apiResponse";
import { ImpactDepthResponseSchema } from "@/features/impact-depth/schema";
import { impactDepthFor } from "@/features/impact-depth/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Per-unit margin-of-error reliability and area-weighted age/disability totals for one alert or polygon. */
export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("bad_request", "Invalid JSON body.", 400);
  }
  const parsed = ImpactRequestSchema.safeParse(body);
  if (!parsed.success) return apiError("bad_request", parsed.error.message, 400);
  let result: Awaited<ReturnType<typeof impactDepthFor>>;
  try {
    result = await impactDepthFor(parsed.data);
  } catch (err) {
    if (err instanceof UpstreamError) {
      return apiError("upstream_unavailable", "The National Weather Service could not be reached and no cached copy is available.", 503);
    }
    throw err;
  }
  if ("error" in result) return apiError("not_found", "Alert not found.", 404);
  return validatedJson(ImpactDepthResponseSchema, result);
}
