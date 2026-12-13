"use client";

import Link from "next/link";
import { CircleCheck, Clock, History, Info, TriangleAlert } from "lucide-react";
import type { AlertDetail, LanguageEstimate } from "@/contracts";
import { EmptyState } from "@/components/common/EmptyState";
import { estimateLabel } from "@/components/common/EstimateText";
import { ErrorState } from "@/components/common/ErrorState";
import { MetricStrip, MetricTile } from "@/components/common/MetricTile";
import { Panel, PanelBody, PanelHeader } from "@/components/common/Panel";
import { Timeline } from "@/components/common/Timeline";
import { Skeleton } from "@/components/ui/skeleton";
import { FLAG_TEXT, languageFlag } from "@/features/alert/labels";
import { routes } from "@/lib/routes";
import { cn } from "cn";
import { CollaborationPanel, NotesPanel } from "./CollaborationPanel";
import { ImpactSummary } from "./ImpactSummary";
import type { WorkflowCounts } from "./logic";
import { MessageReadiness } from "./MessageReadiness";
import { TabJump, useIncidentNav } from "./parts";
import { timelineEntries } from "./timelineEntries";
import type { IncidentData } from "./useIncidentData";

const FLAG_ICON = { phone_alerts: CircleCheck, fcc_template: Clock, no_template: TriangleAlert } as const;

export function OverviewTab({ data, counts }: { data: IncidentData; counts: WorkflowCounts }) {
  const nav = useIncidentNav();
  const { alert } = data;
  const draftsState = data.draftsLoading ? "loading" : "ready";
  const none = data.mode === "demo" ? "No drafts loaded" : "No drafts in this session";
  return (
    <div className="space-y-5">
      {alert.demoNote || data.alertWarnings.length > 0 ? (
        <div className="space-y-1">
          {alert.demoNote ? (
            <p className="flex gap-2 text-xs leading-[1.125rem] text-steel">
              <History aria-hidden className="mt-px size-3.5 shrink-0 text-signal" />
              <span>{alert.demoNote}</span>
            </p>
          ) : null}
          {data.alertWarnings.map((w) => (
            <p key={w} className="flex gap-2 text-xs leading-[1.125rem] text-hazard">
              <Info aria-hidden className="mt-px size-3.5 shrink-0" />
              <span>{w}</span>
            </p>
          ))}
        </div>
      ) : null}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_22.5rem]">
        <div className="min-w-0 space-y-5">
          <ImpactSummary data={data} />
          {data.draftErrors.length > 0 ? <ErrorState error={data.draftErrors[0]} title="Some precomputed drafts could not be loaded" /> : null}
          <MessageReadiness data={data} />
          <TopLanguages data={data} />
          <SourceText alert={alert} />
        </div>

        <div className="min-w-0 space-y-5">
          <section aria-label="Workflow status">
            <MetricStrip columns={2}>
              <MetricTile
                label="Messages in progress"
                href={nav.href("messages")}
                state={draftsState}
                value={counts.drafts === 0 ? "0" : counts.inProgress}
                detail={counts.drafts === 0 ? none : `of ${counts.drafts} drafts, not passed`}
                tone={counts.inProgress > 0 ? "hazard" : "default"}
              />
              <MetricTile
                label="Passed automated checks"
                href={nav.href("messages")}
                state={draftsState}
                value={counts.passed}
                detail={counts.drafts === 0 ? none : `of ${counts.drafts} drafts checked`}
                tone={counts.passed > 0 ? "sage" : "default"}
              />
              <MetricTile label="Pending reviews" href={nav.href("reviews")} value={counts.pendingReviews} detail="waiting for a human reviewer" tone={counts.pendingReviews > 0 ? "hazard" : "default"} />
              <MetricTile label="Approved messages" href={nav.href("reviews")} value={counts.approved} detail="approved for the exact text version" tone={counts.approved > 0 ? "sage" : "default"} />
            </MetricStrip>
          </section>

          <CollaborationPanel data={data} />

          <Panel aria-labelledby="recent-h">
            <PanelHeader id="recent-h" title="Recent activity" description="From this session, newest first" actions={<TabJump tab="timeline">Timeline</TabJump>} />
            <PanelBody>
              {data.events.length === 0 ? (
                <p className="text-[0.8125rem] text-steel">Nothing has happened in this session yet.</p>
              ) : (
                <Timeline label="Recent activity" entries={timelineEntries([...data.events].reverse().slice(0, 6), data.ctx)} />
              )}
            </PanelBody>
          </Panel>

          <NotesPanel data={data} />
        </div>
      </div>
    </div>
  );
}

const TOP_ROWS = 7;

/** The largest language groups in the area, with the ones that can be drafted here pinned first. */
function TopLanguages({ data }: { data: IncidentData }) {
  const languages = data.impact?.languages ?? [];
  if (data.impactState === "loading") {
    return (
      <Panel aria-busy="true" className="space-y-2 p-4">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-24 w-full" />
      </Panel>
    );
  }
  if (languages.length === 0) return null;
  const pinned = languages.filter((l) => l.supportedByLastMile);
  const rest = languages.filter((l) => !l.supportedByLastMile).slice(0, Math.max(3, TOP_ROWS - pinned.length));
  const max = Math.max(...languages.filter((l) => !l.coveredByCurrentPhoneAlerts).map((l) => l.estimate.estimate), 1);
  const rank = new Map(languages.map((l, i) => [l.code, i + 1]));
  return (
    <Panel aria-labelledby="toplang-h">
      <PanelHeader
        id="toplang-h"
        title="Languages prioritized"
        description={'People 5 and older who speak English less than "very well", by language spoken at home'}
        actions={<TabJump tab="languages">All {languages.length} languages</TabJump>}
      />
      <PanelBody flush>
        {pinned.length > 0 ? (
          <>
            <p className="eyebrow border-b border-hairline px-4 py-1.5">Can be drafted and checked here</p>
            <ul className="divide-y divide-hairline">
              {pinned.map((l) => (
                <LanguageRow key={l.code} l={l} rank={rank.get(l.code) ?? 0} max={max} data={data} />
              ))}
            </ul>
            <p className="eyebrow border-y border-hairline px-4 py-1.5">Largest groups in this area</p>
          </>
        ) : null}
        <ul className="divide-y divide-hairline">
          {rest.map((l) => (
            <LanguageRow key={l.code} l={l} rank={rank.get(l.code) ?? 0} max={max} data={data} />
          ))}
        </ul>
      </PanelBody>
    </Panel>
  );
}

function LanguageRow({ l, rank, max, data }: { l: LanguageEstimate; rank: number; max: number; data: IncidentData }) {
  const flag = languageFlag(l);
  const Icon = FLAG_ICON[flag];
  const width = Math.min(100, (l.estimate.estimate / max) * 100);
  return (
    <li className="grid grid-cols-[1.75rem_minmax(0,1fr)] items-center gap-x-2 gap-y-1.5 px-4 py-2.5 sm:grid-cols-[1.75rem_minmax(0,1.3fr)_minmax(0,1fr)_auto]">
      <span className="mono text-[0.6875rem] text-steel">#{rank}</span>
      <div className="min-w-0">
        <p className="truncate text-[0.8125rem] font-medium text-ink" title={l.censusLabel}>
          {l.name}
        </p>
        <p className={cn("flex items-center gap-1 text-xs", flag === "no_template" ? "text-hazard" : "text-steel")}>
          <Icon aria-hidden className="size-3 shrink-0" />
          {FLAG_TEXT[flag]}
        </p>
      </div>
      <div className="col-start-2 min-w-0 sm:col-start-auto">
        <p className="tabular text-xs text-ink">{estimateLabel(l.estimate)}</p>
        <div className="mt-1 h-1 overflow-hidden rounded-full bg-well" aria-hidden>
          <div className={cn("h-full rounded-full", l.coveredByCurrentPhoneAlerts ? "bg-steel/40" : flag === "no_template" ? "bg-signal" : "bg-signal/45")} style={{ width: `${Math.max(width, 1.5)}%` }} />
        </div>
      </div>
      <div className="col-start-2 sm:col-start-auto sm:justify-self-end">
        {l.supportedByLastMile ? (
          <Link href={routes.translate(data.id, { lang: l.code, format: "wea360", mode: data.mode })} className="text-xs font-medium text-signal underline-offset-2 hover:underline">
            Open workspace<span className="sr-only"> for {l.name}</span>
          </Link>
        ) : (
          <span className="text-xs text-steel">Not yet supported</span>
        )}
      </div>
    </li>
  );
}

const ORIGIN_LABEL: Record<AlertDetail["sourceTextOrigin"], string> = {
  CMAMlongtext: "Long phone-alert text from the National Weather Service",
  CMAMtext: "Short phone-alert text from the National Weather Service",
  "headline+instruction": "Headline plus instructions from the National Weather Service alert",
  "headline+description": "Headline plus the start of the description from the National Weather Service alert (it has no instructions)",
  demo: "Verbatim text from the archived warning (historical replay)",
};

export function SourceText({ alert }: { alert: AlertDetail }) {
  return (
    <Panel aria-labelledby="src-h">
      <PanelHeader id="src-h" title="Original English text" description={`${ORIGIN_LABEL[alert.sourceTextOrigin] ?? alert.sourceTextOrigin}. Every translation is checked against this text.`} />
      <PanelBody className="space-y-3">
        <blockquote className="rounded-lg border-l-2 border-signal bg-well/60 px-3.5 py-3 text-[0.8125rem] leading-6 whitespace-pre-wrap text-ink">{alert.sourceText.composeSource}</blockquote>
        {alert.sourceText.description ? (
          <details className="text-[0.8125rem]">
            <summary className="cursor-pointer text-steel hover:text-ink">Full alert description</summary>
            <p className="mt-2 leading-6 whitespace-pre-wrap text-steel">{alert.sourceText.description}</p>
          </details>
        ) : null}
      </PanelBody>
    </Panel>
  );
}

export function NoDraftsYet({ data }: { data: IncidentData }) {
  const first = data.supported[0];
  return (
    <EmptyState
      title="No drafts in this session"
      action={
        first ? (
          <Link href={routes.translate(data.id, { lang: first.code, format: "wea360", mode: data.mode })} className="text-[0.8125rem] font-medium text-signal underline-offset-2 hover:underline">
            Open the translation workspace
          </Link>
        ) : undefined
      }
    >
      Drafts and their check results appear here as soon as one is generated or checked in the translation workspace. Live incidents never generate a draft on their own.
    </EmptyState>
  );
}
