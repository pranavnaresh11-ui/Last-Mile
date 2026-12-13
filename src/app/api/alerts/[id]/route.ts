import type { NextRequest } from "next/server";
import { AlertDetailResponseSchema, CONTRACT_VERSION, DataModeSchema } from "@/contracts";
import { getAlertDetail } from "@/core/nws";
import { apiError, validatedJson } from "@/core/util/apiResponse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const modeParam = request.nextUrl.searchParams.get("mode") ?? "demo";
  const modeParsed = DataModeSchema.safeParse(modeParam);
  const mode = modeParsed.success ? modeParsed.data : "demo";

  const alert = await getAlertDetail(id, mode);
  if (!alert) {
    return apiError("not_found", `Alert "${id}" not found.`, 404);
  }

  return validatedJson(AlertDetailResponseSchema, {
    contractVersion: CONTRACT_VERSION,
    alert,
    warnings: ["STUB: fixture data"],
  });
}
