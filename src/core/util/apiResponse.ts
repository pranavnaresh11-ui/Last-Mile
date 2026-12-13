import { NextResponse } from "next/server";
import type { z } from "zod";
import { ApiErrorSchema } from "@/contracts";

export type ApiErrorCode =
  | "bad_request"
  | "not_found"
  | "upstream_unavailable"
  | "budget_exhausted"
  | "rate_limited"
  | "internal";

export function apiError(code: ApiErrorCode, message: string, status: number): NextResponse {
  const payload = ApiErrorSchema.parse({ error: { code, message } });
  return NextResponse.json(payload, { status });
}

export function validatedJson<T>(schema: z.ZodType<T>, data: unknown, status = 200): NextResponse {
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    return apiError("internal", `Response schema validation failed: ${parsed.error.message}`, 500);
  }
  return NextResponse.json(parsed.data, { status });
}
