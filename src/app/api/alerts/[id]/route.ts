import type { NextRequest } from "next/server";
import { AlertDetailResponseSchema, CONTRACT_VERSION, DataModeSchema } from "@/contracts";
import { getAlertDetail } from "@/core/nws";
import { apiError, validatedJson } from "@/core/util/apiResponse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const modeParsed = DataModeSchema.safeParse(request.nextUrl.searchParams.get("mode") ?? (id.startsWith("demo-") ? "demo" : "live"));
  const mode = modeParsed.success ? modeParsed.data : "live";

  let alert;
  try {
    alert = await getAlertDetail(id, mode);
  } catch {
    return apiError("upstream_unavailable", "Could not reach the National Weather Service for this alert. Try the Hurricane Ida replay.", 502);
  }
  if (!alert) return apiError("not_found", `Alert "${id}" not found.`, 404);

  const warnings: string[] = [];
  if (alert.geometrySource === "none") warnings.push("No map area is available for this alert.");
  if (alert.geometrySource === "zones") warnings.push("Map area built from the alert's forecast zones (the alert had no polygon).");
  return validatedJson(AlertDetailResponseSchema, { contractVersion: CONTRACT_VERSION, alert, warnings });
}
