import type { NextRequest } from "next/server";
import { AlertCurrencySchema, COPY } from "@/contracts";
import { validatedJson } from "@/core/util/apiResponse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const simulate = request.nextUrl.searchParams.get("simulate") ?? "none";

  let status: "demo" | "simulated_cancelled" | "simulated_updated" = "demo";
  let reason = "Historical replay. There is no live NWS message to compare.";

  if (simulate === "cancelled") {
    status = "simulated_cancelled";
    reason = COPY.simulatedLabel;
  } else if (simulate === "updated") {
    status = "simulated_updated";
    reason = COPY.simulatedLabel;
  }

  return validatedJson(AlertCurrencySchema, {
    alertId: id,
    status,
    checkedAt: new Date().toISOString(),
    reason,
    replacedBy: null,
  });
}
