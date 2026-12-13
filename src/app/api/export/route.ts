import type { NextRequest } from "next/server";
import { ExportRequestSchema, ExportResultSchema } from "@/contracts";
import exportOkFixture from "@/contracts/fixtures/export-ok.json";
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

  const parsed = ExportRequestSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("bad_request", parsed.error.message, 400);
  }

  return validatedJson(ExportResultSchema, exportOkFixture);
}
