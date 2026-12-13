"use client";

import Link from "next/link";
import { ChevronRight, CircleAlert, Info, OctagonAlert, RefreshCw, Smartphone, TriangleAlert, type LucideIcon } from "lucide-react";
import type { AlertDetail, AlertSummary, AlertsResponse } from "@/contracts";
import { DemoBadge } from "@/components/common/DemoBadge";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { LoadingRows } from "@/components/common/LoadingRows";
import { Panel, PanelBody, PanelFooter, PanelHeader } from "@/components/common/Panel";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Timeline, type TimelineEntry } from "@/components/common/Timeline";
import { Button } from "@/components/ui/button";
import { isWeaType, relativeTime } from "@/features/alerts/filter";
import { routes } from "@/lib/routes";
import { cn } from "cn";
import { MESSAGE_VERB, feedCounts, recentWarnings, topWarnings } from "./data";
import type { PipelineCounts } from "./messages";
import { etClock, etDateTime } from "./time";

const SEVERITY: Record<string, { Icon: LucideIcon; tone: string }> = {
  Extreme: { Icon: OctagonAlert, tone: "text-crimson" },
  Severe: { Icon: TriangleAlert, tone: "text-hazard" },
  Moderate: { Icon: CircleAlert, tone: "text-steel" },
  Minor: { Icon: Info, tone: "text-steel" },
  Unknown: { Icon: Info, tone: "text-steel" },
};

/** Severity as an icon and a word (never color alone). */
function Severity({ value }: { value: string }) {
  const { Icon, tone } = SEVERITY[value] ?? (SEVERITY.Unknown as { Icon: LucideIcon; tone: string });
  return (
    <span className={cn("inline-flex w-[4.75rem] shrink-0 items-center gap-1.5 text-xs font-medium", tone)}>
      <Icon aria-hidden className="size-3.5 shrink-0" />
      <span className={tone === "text-steel" ? "text-ink" : undefined}>{value}</span>
    </span>
  );
}

const ROW = "group/row flex items-center gap-3 px-4 py-2.5 transition-colors duration-fast hover:bg-well/50 focus-visible:outline-offset-[-2px]";

function FeedBadge({ data }: { data: AlertsResponse | undefined }) {
  if (!data) return null;
  if (data.dataMode === "offline") return <StatusBadge status="offline" />;
  if (data.stale || data.dataMode === "stale") return <StatusBadge status="stale">Stale feed</StatusBadge>;
  return <StatusBadge status="live">Live feed</StatusBadge>;
}

export interface FeedState {
  data: AlertsResponse | undefined;
  isPending: boolean;
  error: unknown;
  refetch: () => void;
}

/**
 * Incidents: the Hurricane Ida replay (always available, labeled) and the live warnings to look at first.
 * Live rows come straight from /api/alerts; when the feed is down the panel says so and the replay stays.
 */
export function IncidentsPanel({ feed, replay, replayId, drafts, now }: { feed: FeedState; replay: AlertDetail | undefined; replayId: string; drafts: PipelineCounts | null; now: Date }) {
  const live = feed.data ? topWarnings(feed.data.alerts, 5) : [];
  const counts = feed.data ? feedCounts(feed.data.alerts) : null;
  const updated = feed.data ? etClock(feed.data.fetchedAt) : null;

  return (
    <Panel aria-labelledby="incidents-h">
      <PanelHeader
        id="incidents-h"
        title="Active incidents"
        badges={<FeedBadge data={feed.data} />}
        actions={
          <Link href={routes.incidents({ mode: "live" })} className="text-xs text-steel hover:text-ink">
            All incidents
          </Link>
        }
      />
      <PanelBody flush>
        <ul className="divide-y divide-hairline">
          <li>
            <Link href={routes.incident(replayId, { mode: "demo" })} className={ROW}>
              {replay ? <Severity value={replay.severity} /> : <span aria-hidden className="w-[4.75rem] shrink-0" />}
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="text-[0.8125rem] leading-5 font-medium text-ink">Hurricane Ida replay</span>
                  <DemoBadge size="xs" />
                </span>
                <span className="block truncate text-xs leading-4 text-steel">
                  {replay ? `${replay.event}${replay.isEmergencyTag ? ", emergency tag" : ""} · ${replay.areaDesc}` : "Archived National Weather Service warning, shown as a historical replay"}
                </span>
              </span>
              {drafts && drafts.total > 0 ? (
                <span className="hidden shrink-0 text-right sm:block">
                  <span className="block text-xs leading-4 text-ink">
                    {drafts.ready} of {drafts.total} drafts ready
                  </span>
                  <span className="block text-[0.6875rem] leading-4 text-steel">{drafts.blocked} blocked</span>
                </span>
              ) : null}
              <ChevronRight aria-hidden className="size-4 shrink-0 text-steel/60 group-hover/row:text-ink" />
            </Link>
          </li>
          {live.map((a) => (
            <WarningRow key={a.id} alert={a} now={now} />
          ))}
        </ul>
        {feed.isPending ? (
          <LoadingRows rows={4} label="Loading live warnings" className="border-t border-hairline" />
        ) : feed.error ? (
          <div className="border-t border-hairline p-3">
            <ErrorState
              error={feed.error}
              title="Live warnings could not be loaded"
              action={
                <Button variant="outline" size="sm" onClick={feed.refetch}>
                  <RefreshCw aria-hidden /> Try again
                </Button>
              }
            />
          </div>
        ) : live.length === 0 ? (
          <EmptyState compact title="No active National Weather Service alerts" className="border-t border-hairline">
            The live feed returned no alerts. The replay above is always available.
          </EmptyState>
        ) : null}
      </PanelBody>
      {counts ? (
        <PanelFooter>
          <span>
            Showing {live.length} of <span className="tabular text-ink">{counts.total}</span> active alerts · <span className="tabular text-ink">{counts.phoneAlertTypes}</span> of a phone-alert
            type
          </span>
          {updated ? (
            <span>
              Updated <time className="mono text-[0.6875rem]" dateTime={feed.data?.fetchedAt}>{updated}</time>
            </span>
          ) : null}
        </PanelFooter>
      ) : null}
    </Panel>
  );
}

function WarningRow({ alert, now }: { alert: AlertSummary; now: Date }) {
  const rel = relativeTime(alert.expires, now);
  const abs = etDateTime(alert.expires, now);
  return (
    <li>
      <Link href={routes.incident(alert.id, { mode: "live" })} className={ROW}>
        <Severity value={alert.severity} />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="text-[0.8125rem] leading-5 font-medium text-ink">{alert.event}</span>
            {isWeaType(alert) ? (
              <span className="inline-flex items-center gap-1 text-[0.6875rem] text-steel">
                <Smartphone aria-hidden className="size-3" /> Phone-alert type
              </span>
            ) : null}
          </span>
          <span className="block truncate text-xs leading-4 text-steel">{alert.areaDesc}</span>
        </span>
        <span className="hidden shrink-0 text-right sm:block">
          {rel ? (
            <>
              <span className="block text-xs leading-4 text-ink" suppressHydrationWarning>
                Expires {rel}
              </span>
              <time className="mono block text-[0.6875rem] leading-4 text-steel" dateTime={alert.expires ?? undefined}>
                {abs}
              </time>
            </>
          ) : (
            <span className="text-xs text-steel">No expiry given</span>
          )}
        </span>
        <ChevronRight aria-hidden className="size-4 shrink-0 text-steel/60 group-hover/row:text-ink" />
      </Link>
    </li>
  );
}

/** The newest messages on the National Weather Service feed, as a timeline. Real feed data only. */
export function WarningActivityPanel({ feed, now }: { feed: FeedState; now: Date }) {
  const recent = feed.data ? recentWarnings(feed.data.alerts, 5) : [];
  const entries: TimelineEntry[] = recent.map((a) => ({
    id: a.id,
    title: (
      <Link href={routes.incident(a.id, { mode: "live" })} className="font-medium hover:underline">
        {a.event} {MESSAGE_VERB[a.messageType]}
      </Link>
    ),
    body: <span className="line-clamp-1">{a.areaDesc}</span>,
    time: etDateTime(a.sent, now) ?? undefined,
    dateTime: a.sent,
    actor: a.senderName,
    status: a.messageType === "Cancel" ? "skipped" : a.messageType === "Update" ? "info" : "live",
  }));

  return (
    <Panel aria-labelledby="activity-h">
      <PanelHeader id="activity-h" title="Recent warning activity" description="Newest messages on the National Weather Service feed" badges={<FeedBadge data={feed.data} />} />
      <PanelBody flush={feed.isPending}>
        {feed.isPending ? (
          <LoadingRows rows={4} label="Loading warning activity" />
        ) : feed.error ? (
          <ErrorState error={feed.error} title="Warning activity could not be loaded" />
        ) : entries.length === 0 ? (
          <EmptyState compact title="No recent activity">
            The live feed has no active alerts right now.
          </EmptyState>
        ) : (
          <Timeline label="Recent warning activity" entries={entries} />
        )}
      </PanelBody>
    </Panel>
  );
}
