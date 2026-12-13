import type { NextRequest } from "next/server";
import { AlertsResponseSchema } from "@/contracts";
import { getAlerts } from "@/core/nws";
import { validatedJson } from "@/core/util/apiResponse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const modeParam = request.nextUrl.searchParams.get("mode");
  const mode = modeParam === "live" ? "live" : "demo";
  const data = await getAlerts(mode);
  return validatedJson(AlertsResponseSchema, data);
}
