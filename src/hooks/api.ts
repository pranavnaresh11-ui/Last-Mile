"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import type { DataMode } from "@/contracts";
import {
  api,
  type AlertSimulation,
  type ComposeInput,
  type ExportInput,
  type ImpactInput,
  type VerifyInput,
} from "@/lib/client/api";
import { recordComposeResult, recordExportResult, recordVerifyResult } from "@/stores/incidentLog";

/** Query keys in one place so pages can invalidate precisely. */
export const queryKeys = {
  alerts: (mode: "live" | "demo") => ["alerts", mode] as const,
  alert: (id: string, mode: DataMode) => ["alert", id, mode] as const,
  alertStatus: (id: string, simulate: AlertSimulation) => ["alert-status", id, simulate] as const,
  impact: (req: ImpactInput) => ["impact", req] as const,
  impactUnits: (req: ImpactInput) => ["impact-units", req] as const,
  gapSummary: () => ["gap-summary"] as const,
  languages: () => ["languages"] as const,
  health: () => ["health"] as const,
};

export function useAlerts(mode: "live" | "demo") {
  return useQuery({
    queryKey: queryKeys.alerts(mode),
    queryFn: ({ signal }) => api.alerts(mode, signal),
    refetchInterval: mode === "live" ? 60_000 : false,
  });
}

export function useAlert(id: string | null, mode: DataMode) {
  return useQuery({
    queryKey: queryKeys.alert(id ?? "", mode),
    queryFn: ({ signal }) => api.alert(id as string, mode, signal),
    enabled: Boolean(id),
  });
}

export function useAlertStatus(id: string | null, simulate: AlertSimulation = "none") {
  return useQuery({
    queryKey: queryKeys.alertStatus(id ?? "", simulate),
    queryFn: ({ signal }) => api.alertStatus(id as string, simulate, signal),
    enabled: Boolean(id),
  });
}

/** Impact is a POST but idempotent for a given request, so it is cached as a query. */
export function useImpact(req: ImpactInput | null) {
  return useQuery({
    queryKey: queryKeys.impact(req ?? { mode: "demo" }),
    queryFn: ({ signal }) => api.impact(req as ImpactInput, signal),
    enabled: req !== null,
    staleTime: 5 * 60_000,
  });
}

export function useImpactUnits(req: ImpactInput | null) {
  return useQuery({
    queryKey: queryKeys.impactUnits(req ?? { mode: "demo" }),
    queryFn: ({ signal }) => api.impactUnits(req as ImpactInput, signal),
    enabled: req !== null,
    staleTime: 5 * 60_000,
  });
}

export function useGapSummary(enabled = true) {
  return useQuery({
    queryKey: queryKeys.gapSummary(),
    queryFn: ({ signal }) => api.gapSummary(signal),
    enabled,
    staleTime: 10 * 60_000,
  });
}

export function useLanguages() {
  return useQuery({
    queryKey: queryKeys.languages(),
    queryFn: ({ signal }) => api.languages(signal),
    staleTime: 10 * 60_000,
  });
}

export function useHealth() {
  return useQuery({
    queryKey: queryKeys.health(),
    queryFn: ({ signal }) => api.health(signal),
    staleTime: 60_000,
  });
}

/**
 * Compose, verify and export are actions: mutations, never cached or retried automatically.
 * Each real server answer for an alert is also written to the incident event log (src/stores/incidentLog.ts),
 * so the incident timeline and audit history show what happened on any screen. Failed requests are not logged.
 */
export function useCompose() {
  return useMutation({
    mutationFn: async (body: ComposeInput) => {
      const result = await api.compose(body);
      recordComposeResult(result);
      return result;
    },
  });
}

export function useVerify() {
  return useMutation({
    mutationFn: async (body: VerifyInput) => {
      const result = await api.verify(body);
      recordVerifyResult(result);
      return result;
    },
  });
}

export function useExport() {
  return useMutation({
    mutationFn: async (body: ExportInput) => {
      const result = await api.export(body);
      recordExportResult({ candidateText: body.candidateText, channel: body.channel }, result);
      return result;
    },
  });
}
