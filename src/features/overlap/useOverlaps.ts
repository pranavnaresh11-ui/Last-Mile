"use client";

import { useQuery } from "@tanstack/react-query";
import type { z } from "zod";
import { ApiErrorSchema } from "@/contracts";
import { ApiClientError } from "@/lib/client/api";
import { AlertOverlapsResponseSchema, OverlapCountsResponseSchema } from "./schema";

async function getParsed<T>(schema: z.ZodType<T>, url: string, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { signal, cache: "no-store" });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    throw new ApiClientError("network", "Could not reach the Last Mile server.", null);
  }
  const json: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const e = ApiErrorSchema.safeParse(json);
    throw new ApiClientError("unknown", e.success ? e.data.error.message : `Request failed with HTTP ${res.status}.`, res.status);
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) throw new ApiClientError("schema_mismatch", `Response from ${url} did not match its schema.`, res.status);
  return parsed.data;
}

export const overlapsUrl = (id: string, mode: "live" | "demo") => `/api/alerts/${encodeURIComponent(id)}/overlaps?mode=${mode}`;
export const overlapCountsUrl = (mode: "live" | "demo") => `/api/alerts/overlaps?mode=${mode}`;

export function useAlertOverlaps(id: string | null, mode: "live" | "demo") {
  return useQuery({
    queryKey: ["alert-overlaps", id ?? "", mode],
    queryFn: ({ signal }) => getParsed(AlertOverlapsResponseSchema, overlapsUrl(id as string, mode), signal),
    enabled: Boolean(id),
    staleTime: 60_000,
  });
}

export function useOverlapCounts(mode: "live" | "demo") {
  return useQuery({
    queryKey: ["alert-overlap-counts", mode],
    queryFn: ({ signal }) => getParsed(OverlapCountsResponseSchema, overlapCountsUrl(mode), signal),
    refetchInterval: mode === "live" ? 60_000 : false,
    staleTime: 30_000,
  });
}
