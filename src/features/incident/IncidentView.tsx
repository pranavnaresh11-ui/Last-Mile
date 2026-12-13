"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ExternalLink, Languages, Map as MapIcon, Siren } from "lucide-react";
import type { Format } from "@/contracts";
import { AvatarStack } from "@/components/common/Avatar";
import { DemoBadge } from "@/components/common/DemoBadge";
import { ErrorState } from "@/components/common/ErrorState";
import { PageBody, PageHeader, PageMeta } from "@/components/common/Page";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { SupportBadge } from "@/core/metrics";
import { usePageCrumb } from "@/hooks/usePageCrumb";
import { DEMO_INCIDENT_ID, routes } from "@/lib/routes";
import { useDataModeStore } from "@/stores/dataMode";
import { useShellStore } from "@/stores/shell";
import { cn } from "cn";
import { AuditTab } from "./AuditTab";
import { ExportsTab } from "./ExportsTab";
import { LanguagesTab } from "./LanguagesTab";
import { INCIDENT_TABS, formatET, incidentStatus, messageParam, parseMessageParam, parseTab, workflowCounts, type IncidentTabId } from "./logic";
import { MapImpactTab } from "./MapImpactTab";
import { MessagesTab } from "./MessagesTab";
import { OverviewTab } from "./OverviewTab";
import { IncidentNavProvider, type IncidentNav } from "./parts";
import { ReviewsTab } from "./ReviewsTab";
import { TimelineTab } from "./TimelineTab";
import { useIncidentData } from "./useIncidentData";

export function incidentTitle(alert: { id: string; event: string }): string {
  return alert.id === DEMO_INCIDENT_ID ? "Hurricane Ida replay" : alert.event;
}

/**
 * Incident Command: one workspace for a warning. The warning, impact, languages, check results and exports are
 * real (API hooks). The team, reviews, notes and escalation are session state on sample people (DEMO DATA).
 */
export function IncidentView({ id, mode, support }: { id: string; mode: "live" | "demo"; support: Record<string, SupportBadge> }) {
  const { alertQ, data } = useIncidentData(id, mode);
  const alert = data?.alert;
  const pathname = usePathname() ?? routes.incident(id);
  const searchParams = useSearchParams();
  const tab = parseTab(searchParams?.get("tab"));
  const selectedMessage = parseMessageParam(searchParams?.get("msg"));

  const setMode = useDataModeStore((s) => s.setMode);
  const setCurrentIncident = useShellStore((s) => s.setCurrentIncident);
  usePageCrumb(alert ? incidentTitle(alert) : null);
  useEffect(() => {
    if (!alert) return;
    setMode(alert.dataMode, alert.sent);
    setCurrentIncident({ id: alert.id, title: incidentTitle(alert), area: alert.areaDesc, dataMode: alert.dataMode });
  }, [alert, setMode, setCurrentIncident]);

  const href = useCallback(
    (next: IncidentTabId, message?: { languageCode: string; format: Format }) => {
      const p = new URLSearchParams(searchParams?.toString() ?? "");
      if (next === "overview") p.delete("tab");
      else p.set("tab", next);
      if (message) p.set("msg", messageParam(message.languageCode, message.format));
      else if (next !== "messages" && next !== "reviews" && next !== "exports") p.delete("msg");
      const s = p.toString();
      return s ? `${pathname}?${s}` : pathname;
    },
    [pathname, searchParams],
  );
  const panelRef = useRef<HTMLDivElement | null>(null);
  const go = useCallback(
    (next: IncidentTabId, message?: { languageCode: string; format: Format }) => {
      // Native history: the tab switches at once, the URL stays shareable, and Back returns to the last tab.
      window.history.pushState(null, "", href(next, message));
      if (next !== tab) document.getElementById("main")?.scrollTo({ top: 0 });
    },
    [href, tab],
  );
  const nav = useMemo<IncidentNav>(() => ({ go, href }), [go, href]);

  const [now] = useState(() => new Date());
  const counts = useMemo(() => (data ? workflowCounts(data.snapshots, data.workspace.reviews, data.version, data.events) : null), [data]);

  const back = (
    <Link href={routes.incidents({ mode })} className="inline-flex items-center gap-1 text-[0.8125rem] text-steel hover:text-ink">
      <ArrowLeft aria-hidden className="size-3.5" /> All incidents
    </Link>
  );

  if (alertQ.isPending) {
    return (
      <>
        <PageHeader title="Loading incident" eyebrow="Incident" description="Fetching the warning from the server." />
        <PageBody>
          <div className="space-y-4" aria-busy="true">
            <Skeleton className="h-40 w-full rounded-xl" />
            <Skeleton className="h-64 w-full rounded-xl" />
          </div>
        </PageBody>
      </>
    );
  }
  if (alertQ.isError || !data || !alert || !counts) {
    return (
      <>
        <PageHeader title="Incident not available" eyebrow="Incident" />
        <PageBody>
          <div className="max-w-reading space-y-4">
            <ErrorState
              error={alertQ.error}
              title="This warning could not be loaded"
              action={
                <Button size="sm" variant="outline" onClick={() => void alertQ.refetch()}>
                  Try again
                </Button>
              }
            />
            {back}
          </div>
        </PageBody>
      </>
    );
  }

  const statusView = incidentStatus(alert, data.currency, now);
  const tabCount: Partial<Record<IncidentTabId, number>> = {
    languages: data.impact?.languages.length,
    messages: data.snapshots.length || undefined,
    reviews: counts.pendingReviews || undefined,
    exports: counts.exportsPrepared || undefined,
    timeline: data.events.length || undefined,
  };

  const onTabKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const i = INCIDENT_TABS.findIndex((t) => t.id === tab);
    let next = -1;
    if (e.key === "ArrowRight") next = (i + 1) % INCIDENT_TABS.length;
    else if (e.key === "ArrowLeft") next = (i - 1 + INCIDENT_TABS.length) % INCIDENT_TABS.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = INCIDENT_TABS.length - 1;
    if (next < 0) return;
    e.preventDefault();
    const target = INCIDENT_TABS[next];
    if (!target) return;
    go(target.id);
    requestAnimationFrame(() => document.getElementById(`incident-tab-${target.id}`)?.focus());
  };

  return (
    <IncidentNavProvider value={nav}>
      <PageHeader
        eyebrow={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span>Incident</span>
            <span aria-hidden className="text-steel/50">/</span>
            <span className="mono max-w-[16rem] truncate tracking-normal normal-case" title={alert.id}>
              {alert.id}
            </span>
          </span>
        }
        title={incidentTitle(alert)}
        badges={
          <>
            {alert.isEmergencyTag ? (
              <span className="inline-flex h-5 items-center gap-1 rounded-md border border-crimson/45 bg-glow px-1.5 text-[0.6875rem] font-semibold tracking-wide text-crimson">
                <Siren aria-hidden className="size-3" /> EMERGENCY
              </span>
            ) : null}
            {alert.dataMode === "demo" ? <DemoBadge /> : null}
            <span title={statusView.reason}>
              <StatusBadge status={statusView.status}>{statusView.label}</StatusBadge>
            </span>
          </>
        }
        description={alert.areaDesc}
        meta={
          <>
            <PageMeta label="Hazard">
              {alert.event}
              <span className="text-steel"> · {alert.severity}</span>
            </PageMeta>
            <PageMeta label="Source">
              <a href={alert.sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline decoration-hairline underline-offset-2 hover:decoration-steel">
                {alert.senderName}
                <ExternalLink aria-hidden className="size-3 text-steel" />
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            </PageMeta>
            <PageMeta label="Last updated" mono>
              <time dateTime={alert.sent}>{formatET(alert.sent)}</time>
            </PageMeta>
            {alert.expires ? (
              <PageMeta label={alert.dataMode === "demo" ? "Expired" : "Expires"} mono>
                <time dateTime={alert.expires}>{formatET(alert.expires)}</time>
              </PageMeta>
            ) : null}
            <PageMeta label="Team">
              <span className="inline-flex items-center gap-1.5 align-middle">
                {data.team.length > 0 ? <AvatarStack people={data.team} size="xs" /> : <span className="text-steel">Nobody assigned</span>}
                <DemoBadge size="xs" />
              </span>
            </PageMeta>
            <PageMeta label="Organization">
              <span className="inline-flex items-center gap-1.5">
                {data.org.shortName}
                <DemoBadge size="xs" />
              </span>
            </PageMeta>
          </>
        }
        actions={
          <>
            <Link href={routes.map({ incident: alert.id, mode })} className={buttonVariants({ variant: "outline", size: "sm" })}>
              <MapIcon aria-hidden /> Open on map
            </Link>
            <Link href={routes.translate(alert.id, { mode, lang: data.supported[0]?.code, format: "wea360" })} className={buttonVariants({ size: "sm" })}>
              <Languages aria-hidden /> Translation workspace
            </Link>
          </>
        }
      >
        <div role="tablist" aria-label="Incident sections" onKeyDown={onTabKey} className="-mx-4 flex gap-0.5 overflow-x-auto px-4 [scrollbar-width:none] sm:-mx-6 sm:px-6 [&::-webkit-scrollbar]:hidden">
          {INCIDENT_TABS.map((t) => {
            const active = t.id === tab;
            const count = tabCount[t.id];
            return (
              <button
                key={t.id}
                id={`incident-tab-${t.id}`}
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls="incident-tabpanel"
                tabIndex={active ? 0 : -1}
                onClick={() => go(t.id)}
                className={cn(
                  "relative inline-flex h-9 shrink-0 items-center gap-1.5 rounded-t-md px-2.5 text-[0.8125rem] font-medium whitespace-nowrap outline-offset-[-2px] transition-colors",
                  active ? "text-ink" : "text-steel hover:text-ink",
                )}
              >
                {t.label}
                {count !== undefined ? <span className={cn("mono rounded-[4px] px-1 text-[0.6875rem] leading-4", active ? "bg-well text-ink" : "bg-well/60 text-steel")}>{count}</span> : null}
                <span aria-hidden className={cn("absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-signal transition-opacity", active ? "opacity-100" : "opacity-0")} />
              </button>
            );
          })}
        </div>
      </PageHeader>

      <PageBody>
        <div ref={panelRef} id="incident-tabpanel" role="tabpanel" aria-labelledby={`incident-tab-${tab}`} tabIndex={-1} className="outline-none">
          {tab === "overview" ? <OverviewTab data={data} counts={counts} /> : null}
          {tab === "map" ? <MapImpactTab data={data} /> : null}
          {tab === "languages" ? <LanguagesTab data={data} support={support} /> : null}
          {tab === "messages" ? <MessagesTab data={data} selected={selectedMessage} /> : null}
          {tab === "reviews" ? <ReviewsTab data={data} selected={selectedMessage} /> : null}
          {tab === "exports" ? <ExportsTab data={data} selected={selectedMessage} /> : null}
          {tab === "timeline" ? <TimelineTab data={data} /> : null}
          {tab === "audit" ? <AuditTab data={data} /> : null}
        </div>
      </PageBody>
    </IncidentNavProvider>
  );
}
