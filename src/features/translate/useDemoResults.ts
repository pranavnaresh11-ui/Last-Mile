"use client";

import { useQueries } from "@tanstack/react-query";
import type { ComposeResult, Format } from "@/contracts";
import { isPlaceholderGate } from "@/features/studio/logic";
import { api } from "@/lib/client/api";
import type { FormatVerdict } from "./logic";
import { humanizeText, whyBlocked } from "./logic";

/** Formats the demo serves a precomputed result for (real model runs stored by the server; not the flyer). */
export const DEMO_FORMATS: Format[] = ["wea360", "wea90", "sms", "radio"];

export const demoResultKey = (alertId: string, languageCode: string, format: Format) => ["demo-compose", alertId, languageCode, format] as const;

/**
 * The server's precomputed demo results for one language, one request per format.
 * This is the real /api/compose route in demo mode: it re-runs the rule checks and signs a token only for
 * a pass. Nothing is decided here; a format with no stored result simply has no verdict.
 */
export function useDemoResults(alertId: string | null, languageCode: string | null, enabled: boolean) {
  const results = useQueries({
    queries: DEMO_FORMATS.map((format) => ({
      queryKey: demoResultKey(alertId ?? "", languageCode ?? "", format),
      queryFn: () => api.compose({ alertId: alertId as string, mode: "demo", languageCode: languageCode as string, format, translator: "llm" }),
      enabled: enabled && Boolean(alertId) && Boolean(languageCode),
      staleTime: 5 * 60_000,
      retry: false,
    })),
  });
  const byFormat = new Map<Format, ComposeResult>();
  DEMO_FORMATS.forEach((format, i) => {
    const data = results[i]?.data;
    if (data && !isPlaceholderGate(data.final)) byFormat.set(format, data);
  });
  return {
    byFormat,
    pending: enabled && results.some((r) => r.isPending),
    /** True for a format whose request has settled, with or without a stored result. */
    settled: (format: Format) => {
      const i = DEMO_FORMATS.indexOf(format);
      return i === -1 || !enabled || Boolean(results[i] && !results[i].isPending);
    },
  };
}

export function verdictOf(format: Format, result: ComposeResult | undefined): FormatVerdict {
  if (!result) return { format, status: null, reason: null };
  const first = whyBlocked(result.final)?.reasons[0];
  return { format, status: result.final.status, reason: first ? `${first.label}: ${humanizeText(first.reason)}` : null };
}
