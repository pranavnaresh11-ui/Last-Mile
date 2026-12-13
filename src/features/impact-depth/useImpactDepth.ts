"use client";

import { useQuery } from "@tanstack/react-query";
import { ApiErrorSchema } from "@/contracts";
import { ApiClientError, type ImpactInput } from "@/lib/client/api";
import { IMPACT_DEPTH_PATH, ImpactDepthResponseSchema, type ImpactDepthResponse } from "./schema";

export async function fetchImpactDepth(req: ImpactInput, signal?: AbortSignal): Promise<ImpactDepthResponse> {
  let res: Response;
  try {
    res = await fetch(IMPACT_DEPTH_PATH, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(req),
      signal,
      cache: "no-store",
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    throw new ApiClientError("network", "Could not reach the Last Mile server.", null);
  }
  const json: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const e = ApiErrorSchema.safeParse(json);
    throw new ApiClientError("unknown", e.success ? e.data.error.message : `Request failed with HTTP ${res.status}.`, res.status);
  }
  const parsed = ImpactDepthResponseSchema.safeParse(json);
  if (!parsed.success) throw new ApiClientError("schema_mismatch", `Unexpected response: ${parsed.error.message}`, res.status);
  return parsed.data;
}

export function useImpactDepth(req: ImpactInput | null) {
  return useQuery({
    queryKey: ["impact-depth", req ?? { mode: "demo" }],
    queryFn: ({ signal }) => fetchImpactDepth(req as ImpactInput, signal),
    enabled: req !== null,
    staleTime: 5 * 60_000,
  });
}
