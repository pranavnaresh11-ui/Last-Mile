import type { NextRequest } from "next/server";
import { ImpactRequestSchema, ImpactResultSchema } from "@/contracts";
import { impactFor } from "@/core/geo/resolve";
import { UpstreamError } from "@/core/nws/client";
import { apiError, validatedJson } from "@/core/util/apiResponse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("bad_request", "Invalid JSON body.", 400);
  }

  const parsed = ImpactRequestSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("bad_request", parsed.error.message, 400);
  }

  let result: Awaited<ReturnType<typeof impactFor>>;
  try {
    result = await impactFor(parsed.data);
  } catch (err) {
    if (err instanceof UpstreamError) {
      return apiError("upstream_unavailable", "The National Weather Service could not be reached and no cached copy is available.", 503);
    }
    throw err;
  }
  if ("error" in result) {
    return apiError("not_found", "Alert not found.", 404);
  }
  return validatedJson(ImpactResultSchema, result);
}
