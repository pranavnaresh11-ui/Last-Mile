// Export (BUILD_SPEC 13.3, A-011). Refusals are 200 with ok: false and the reason; bad input is 400.
import type { NextRequest } from "next/server";
import { ExportRequestSchema, ExportResultSchema } from "@/contracts";
import { checkCurrency, runExport } from "@/core/currency";
import { verifyToken } from "@/core/security/token";
import { apiError, validatedJson } from "@/core/util/apiResponse";
import { contentFor, resolveSource, serverCurrencyDeps } from "../_shared/gate-service";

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

  // 1. Parse ExportRequest.
  const parsed = ExportRequestSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("bad_request", parsed.error.message, 400);
  }

  try {
    const currencyDeps = serverCurrencyDeps();
    const result = await runExport(parsed.data, {
      verifyToken: (token, text) => verifyToken(token, text),
      loadSource: async (alertId, mode) => {
        const s = await resolveSource({ alertId, mode });
        return s ? { text: s.composeSource, alertTypeKey: s.alertTypeKey } : null;
      },
      content: (code) => contentFor(code)?.content ?? null,
      checkCurrency: (alertId, simulate) => checkCurrency(alertId, simulate, currencyDeps),
      now: () => new Date(),
    });
    return validatedJson(ExportResultSchema, result);
  } catch {
    return apiError("internal", "Export failed on the server.", 500);
  }
}
