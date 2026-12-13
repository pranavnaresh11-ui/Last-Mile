"use client";

import { useQueries } from "@tanstack/react-query";
import { useEffect, useMemo } from "react";
import type { AlertDetail, Format, ImpactResult, LanguageInfo } from "@/contracts";
import { demoMember, demoMembersOf, demoOrg, type DemoMember, type DemoOrganization } from "@/demo";
import { useAlert, useAlertStatus, useImpact, useImpactUnits, useLanguages } from "@/hooks/api";
import { api } from "@/lib/client/api";
import { DEMO_INCIDENT_ID } from "@/lib/routes";
import {
  ensureIncidentLogHydrated,
  logIncidentEvent,
  messageKey,
  recordComposeResult,
  snapshotKey,
  useIncidentLog,
  type IncidentEvent,
  type MessageSnapshot,
} from "@/stores/incidentLog";
import { ensureWorkspaceHydrated, initialWorkspace, useIncidentWorkspace, type IncidentWorkspace } from "@/stores/incidentWorkspace";
import { useShellStore } from "@/stores/shell";
import { DEMO_PRECOMPUTED_FORMATS, versionFacts, type EventContext } from "./logic";
import { emptyReview, type ReviewRecord, type VersionFacts } from "./review";

export interface IncidentData {
  id: string;
  mode: "live" | "demo";
  alert: AlertDetail;
  alertWarnings: string[];
  impact: ImpactResult | undefined;
  impactState: "none" | "loading" | "error" | "ready";
  impactError: unknown;
  units: ReturnType<typeof useImpactUnits>;
  currency: ReturnType<typeof useAlertStatus>["data"];
  /** Languages Last Mile can draft and check (sourced configs), most people in this area first. */
  supported: LanguageInfo[];
  languagesLoading: boolean;
  /** True while the precomputed demo drafts are still arriving. */
  draftsLoading: boolean;
  draftErrors: unknown[];
  events: IncidentEvent[];
  snapshots: MessageSnapshot[];
  snapshot: (languageCode: string, format: Format) => MessageSnapshot | undefined;
  version: (languageCode: string, format: Format) => VersionFacts;
  token: (languageCode: string, format: Format) => string | null;
  review: (languageCode: string, format: Format) => ReviewRecord;
  workspace: IncidentWorkspace;
  /** SAMPLE organization and people (src/demo): always rendered with a DEMO DATA label. */
  org: DemoOrganization;
  team: DemoMember[];
  assignable: DemoMember[];
  ctx: EventContext;
  languageName: (code: string) => string;
  nativeName: (code: string) => string | null;
}

/**
 * Everything the incident workspace shows, from the real API hooks, the session event log and the
 * collaboration store. Tabs read this object; none of them fetches on its own.
 */
export function useIncidentData(id: string, mode: "live" | "demo"): { alertQ: ReturnType<typeof useAlert>; data: IncidentData | null } {
  const alertQ = useAlert(id, mode);
  const alert = alertQ.data?.alert;
  const impactReq = useMemo(() => (alert && alert.impactAvailable !== "none" ? { alertId: alert.id, mode } : null), [alert, mode]);
  const impactQ = useImpact(impactReq);
  const unitsQ = useImpactUnits(impactReq);
  const langsQ = useLanguages();
  const statusQ = useAlertStatus(alert ? alert.id : null);

  useEffect(() => {
    ensureIncidentLogHydrated();
    ensureWorkspaceHydrated();
    useIncidentWorkspace.getState().ensure(id);
  }, [id]);

  const supported = useMemo(() => {
    const all = langsQ.data?.languages ?? [];
    const est = new Map((impactQ.data?.languages ?? []).map((l) => [l.code, l.estimate.estimate]));
    return [...all].sort((a, b) => (est.get(b.code) ?? -1) - (est.get(a.code) ?? -1));
  }, [langsQ.data, impactQ.data]);

  // The demo serves precomputed drafts for the Ida replay: real server answers (rule checks re-run, token re-signed).
  // They are loaded so the workspace shows the true state of every message. Live incidents never auto-generate.
  const isReplay = mode === "demo" && id === DEMO_INCIDENT_ID;
  const draftTargets = useMemo(
    () => (isReplay && alert ? supported.flatMap((l) => DEMO_PRECOMPUTED_FORMATS.map((format) => ({ languageCode: l.code, format }))) : []),
    [isReplay, alert, supported],
  );
  const drafts = useQueries({
    queries: draftTargets.map((t) => ({
      queryKey: ["incident-draft", id, t.languageCode, t.format] as const,
      queryFn: async () => {
        const result = await api.compose({ alertId: id, mode, languageCode: t.languageCode, format: t.format, translator: "llm" });
        recordComposeResult(result);
        return result.final.textHash;
      },
      staleTime: 30 * 60_000,
      refetchOnWindowFocus: false,
      retry: false,
    })),
    combine: (results) => ({ loading: results.some((q) => q.isPending), errors: results.filter((q) => q.isError).map((q) => q.error as unknown) }),
  });
  const draftsLoading = drafts.loading;
  const draftErrors = drafts.errors;

  // Real things that happened in this session, logged once each.
  useEffect(() => {
    if (!alert) return;
    logIncidentEvent({
      incidentId: alert.id,
      kind: "incident_opened",
      origin: "server",
      key: `opened|${alert.id}`,
      detail: { event: alert.event, sender: alert.senderName, dataMode: alert.dataMode, sent: alert.sent, messageType: alert.messageType },
    });
  }, [alert]);
  const impact = impactQ.data;
  useEffect(() => {
    if (!alert || !impact || impact.level === "none") return;
    logIncidentEvent({
      incidentId: alert.id,
      kind: "impact_computed",
      origin: "server",
      key: `impact|${alert.id}`,
      detail: { level: impact.level, units: impact.unitsIntersected, vintage: impact.dataVintage, table: impact.tableUsed, estimateOtherThanSpanish: Math.round(impact.totals.lepOtherThanSpanish.estimate) },
    });
    if (impact.languages.length > 0) {
      logIncidentEvent({
        incidentId: alert.id,
        kind: "languages_identified",
        origin: "server",
        key: `langs|${alert.id}`,
        detail: { languages: impact.languages.length, supported: impact.languages.filter((l) => l.supportedByLastMile).length, noFccTemplate: impact.languages.filter((l) => !l.fccTemplateLanguage && !l.coveredByCurrentPhoneAlerts).length },
      });
    }
  }, [alert, impact]);

  const allEvents = useIncidentLog((s) => s.events);
  const allSnapshots = useIncidentLog((s) => s.snapshots);
  const tokens = useIncidentLog((s) => s.tokens);
  const storedWorkspace = useIncidentWorkspace((s) => s.workspaces[id]);
  const orgId = useShellStore((s) => s.orgId);

  const events = useMemo(() => allEvents.filter((e) => e.incidentId === id), [allEvents, id]);
  const snapshots = useMemo(() => Object.values(allSnapshots).filter((s) => s.incidentId === id), [allSnapshots, id]);
  const workspace = useMemo(() => storedWorkspace ?? initialWorkspace(id), [storedWorkspace, id]);

  // A decision made for an older text version is cleared as soon as a newer version is known.
  useEffect(() => {
    const versions: Record<string, VersionFacts> = {};
    for (const s of snapshots) versions[messageKey(s.languageCode, s.format)] = versionFacts(s, tokens[snapshotKey(id, s.languageCode, s.format)]);
    if (Object.keys(versions).length > 0) useIncidentWorkspace.getState().reconcile(id, versions);
  }, [snapshots, tokens, id]);

  const data = useMemo<IncidentData | null>(() => {
    if (!alert) return null;
    const names = new Map<string, { name: string; native: string | null }>();
    for (const l of impact?.languages ?? []) names.set(l.code, { name: l.name, native: null });
    for (const l of langsQ.data?.languages ?? []) names.set(l.code, { name: l.name, native: l.nativeName });
    const languageName = (code: string) => names.get(code)?.name ?? code;
    const org = demoOrg(orgId);
    const team = workspace.assigneeIds.map((m) => demoMember(m)).filter((m): m is DemoMember => Boolean(m));
    const assignable = [...new Map([...demoMembersOf(org.id), ...team].map((m) => [m.id, m])).values()];
    const snapshot = (languageCode: string, format: Format) => allSnapshots[snapshotKey(id, languageCode, format)];
    return {
      id,
      mode,
      alert,
      alertWarnings: alertQ.data?.warnings ?? [],
      impact,
      impactState: impactReq === null ? "none" : impactQ.isError ? "error" : impact ? "ready" : "loading",
      impactError: impactQ.error,
      units: unitsQ,
      currency: statusQ.data,
      supported,
      languagesLoading: langsQ.isPending,
      draftsLoading,
      draftErrors,
      events,
      snapshots,
      snapshot,
      version: (languageCode, format) => versionFacts(snapshot(languageCode, format), tokens[snapshotKey(id, languageCode, format)]),
      token: (languageCode, format) => {
        const t = tokens[snapshotKey(id, languageCode, format)];
        const s = snapshot(languageCode, format);
        return t && s && t.textHash === s.gate.textHash ? t.token : null;
      },
      review: (languageCode, format) => workspace.reviews[messageKey(languageCode, format)] ?? emptyReview(languageCode, format),
      workspace,
      org,
      team,
      assignable,
      ctx: { languageName, memberName: (m) => demoMember(m)?.name ?? null },
      languageName,
      nativeName: (code) => names.get(code)?.native ?? null,
    };
  }, [alert, alertQ.data, impact, impactReq, impactQ.isError, impactQ.error, unitsQ, statusQ.data, supported, langsQ.data, langsQ.isPending, draftsLoading, draftErrors, events, snapshots, allSnapshots, tokens, workspace, orgId, id, mode]);

  return { alertQ, data };
}
