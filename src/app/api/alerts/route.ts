import type { NextRequest } from "next/server";
import { AlertsResponseSchema } from "@/contracts";
import { getAlerts } from "@/core/nws";
import { validatedJson } from "@/core/util/apiResponse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const mode = request.nextUrl.searchParams.get("mode") === "live" ? "live" : "demo";
  return validatedJson(AlertsResponseSchema, await getAlerts(mode));
}
