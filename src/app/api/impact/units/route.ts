import type { NextRequest } from "next/server";
import { CONTRACT_VERSION, ImpactRequestSchema, ImpactUnitsResponseSchema } from "@/contracts";
import { impactUnitsFor } from "@/core/geo/resolve";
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

  const result = await impactUnitsFor(parsed.data);
  if ("error" in result) {
    return apiError("not_found", "Alert not found.", 404);
  }
  return validatedJson(ImpactUnitsResponseSchema, { contractVersion: CONTRACT_VERSION, ...result });
}
