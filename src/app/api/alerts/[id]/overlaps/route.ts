import type { NextRequest } from "next/server";
import { apiError, validatedJson } from "@/core/util/apiResponse";
import { AlertOverlapsResponseSchema } from "@/features/overlap/schema";
import { alertOverlaps, OverlapNotFound } from "@/features/overlap/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Other alerts whose areas overlap this one, compared side by side (Overlapping alerts). */
export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const raw = request.nextUrl.searchParams.get("mode");
  const mode = raw === "demo" || (raw === null && id.startsWith("demo-")) ? "demo" : "live";
  try {
    return validatedJson(AlertOverlapsResponseSchema, await alertOverlaps(id, mode));
  } catch (err) {
    if (err instanceof OverlapNotFound) return apiError("not_found", `Alert "${id}" not found.`, 404);
    return apiError("upstream_unavailable", "Could not reach the National Weather Service to compare overlapping alerts.", 502);
  }
}
