import type { NextRequest } from "next/server";
import { apiError, validatedJson } from "@/core/util/apiResponse";
import { OverlapCountsResponseSchema } from "@/features/overlap/schema";
import { overlapCounts } from "@/features/overlap/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Overlap counts for every alert in the list (Overlapping alerts). */
export async function GET(request: NextRequest) {
  const mode = request.nextUrl.searchParams.get("mode") === "demo" ? "demo" : "live";
  try {
    return validatedJson(OverlapCountsResponseSchema, await overlapCounts(mode));
  } catch {
    return apiError("internal", "Overlapping alerts could not be compared.", 500);
  }
}
