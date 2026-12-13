// UpdateLock (BUILD_SPEC 13.2, A-011). `simulate` is honored only for demo ids.
import type { NextRequest } from "next/server";
import { AlertCurrencySchema } from "@/contracts";
import { checkCurrency, parseSimulate } from "@/core/currency";
import { apiError, validatedJson } from "@/core/util/apiResponse";
import { serverCurrencyDeps } from "../../_shared/gate-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!id) return apiError("bad_request", "Missing alert id.", 400);
  const simulate = parseSimulate(request.nextUrl.searchParams.get("simulate"));
  try {
    return validatedJson(AlertCurrencySchema, await checkCurrency(id, simulate, serverCurrencyDeps()));
  } catch {
    return apiError("internal", "Alert status check failed on the server.", 500);
  }
}
