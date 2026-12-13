"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { demoOrg } from "@/demo";
import type { MetricState } from "@/components/common/MetricTile";
import { PageBody, PageHeader, PageMeta } from "@/components/common/Page";
import { buttonVariants } from "@/components/ui/button";
import { TopBarActions } from "@/components/shell/TopBarActions";
import { useAlert, useAlerts, useGapSummary, useImpact, useImpactUnits } from "@/hooks/api";
import { DEMO_INCIDENT_ID, routes } from "@/lib/routes";
import { useDataModeStore } from "@/stores/dataMode";
import { useShellStore } from "@/stores/shell";
import { communicationGaps, feedCounts, realGapSummary } from "./data";
import { GapsPanel } from "./GapsPanel";
import { IncidentsPanel, WarningActivityPanel, type FeedState } from "./IncidentPanels";
import { ApprovalsPanel, VerificationPanel } from "./MessagePanels";
import { buildStory, groupByLanguage, pipelineCounts, type MessageSummary } from "./messages";
import { NewIncidentMenu } from "./NewIncidentMenu";
import { OverviewHero, ReplayMapFigure } from "./OverviewHero";
import { OverviewMetrics } from "./OverviewMetrics";
import { StoryStrip, type MetricsHeadline } from "./StoryStrip";
import { TeamActivityPanel } from "./TeamActivityPanel";
import { etClock, etDay } from "./time";

export type { MetricsHeadline } from "./StoryStrip";

/** Kept for older imports: the replay id lives in the route map. */
export const DEMO_ALERT_ID = DEMO_INCIDENT_ID;

const REQUEST = { alertId: DEMO_INCIDENT_ID, mode: "demo" } as const;

export interface OverviewViewProps {
  /** Replay drafts as the server checked them (loadDemoMessages). */
  messages: MessageSummary[];
  /** Why there are no replay drafts, when there are none. */
  messagesProblem: string | null;
  /** Measured catch rates; empty until the seeded-error run has produced real numbers. */
  metrics: MetricsHeadline[];
  /** The operational split from Research's copy, or null when the file is missing. */
  operations: string | null;
}

function queryState(q: { isPending: boolean; isError: boolean }): MetricState {
  return q.isPending ? "loading" : q.isError ? "error" : "ready";
}

/**
 * Overview: what is active now, who the replay warning may not have reached, and where every draft stands.
 * Live panels read the National Weather Service feed; replay panels read the Hurricane Ida snapshot and
 * carry a DEMO DATA label; team panels are sample data and carry the same label.
 */
export function OverviewView({ messages, messagesProblem, metrics, operations }: OverviewViewProps) {
  const impactQ = useImpact(REQUEST);
  const unitsQ = useImpactUnits(REQUEST);
  const alertQ = useAlert(DEMO_INCIDENT_ID, "demo");
  const feedQ = useAlerts("live");
  const gapQ = useGapSummary();
  const orgId = useShellStore((s) => s.orgId);
  const setMode = useDataModeStore((s) => s.setMode);
  const org = demoOrg(orgId);

  // The headline on this screen is the replay, so the top-bar badge says DEMO DATA; live panels carry their own label.
  useEffect(() => setMode("demo"), [setMode]);

  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);

  const impact = impactQ.data;
  const story = useMemo(() => buildStory(messages), [messages]);
  const languageGroups = useMemo(() => groupByLanguage(messages), [messages]);
  const gaps = useMemo(() => (impact && impact.level !== "none" ? communicationGaps(impact, languageGroups.map((g) => g.code)) : null), [impact, languageGroups]);
  const drafts = messages.length > 0 ? pipelineCounts(messages) : null;
  const feed: FeedState = { data: feedQ.data, isPending: feedQ.isPending, error: feedQ.isError ? feedQ.error : null, refetch: () => void feedQ.refetch() };
  const counts = feedQ.data ? feedCounts(feedQ.data.alerts) : null;

  return (
    <>
      <PageHeader
        title="Operations overview"
        description={<span className="hidden sm:inline">Who active warnings may not reach in their language.</span>}
        meta={
          <>
            <PageMeta label="Organization">
              {org.shortName}
            </PageMeta>
            <PageMeta label="Now" mono>
              <time dateTime={now.toISOString()} suppressHydrationWarning>
                {etDay(now)} · {etClock(now)}
              </time>
            </PageMeta>
          </>
        }
        actions={
          <>
            <NewIncidentMenu incidentId={DEMO_INCIDENT_ID} />
          </>
        }
      />
      <TopBarActions>
        <Link href={routes.breakIt()} className={buttonVariants({ variant: "ghost", size: "sm" })}>
          Break a translation
        </Link>
      </TopBarActions>

      <PageBody className="space-y-10">
        <OverviewHero
          alertId={DEMO_INCIDENT_ID}
          alert={alertQ.data?.alert}
          impact={impact}
          impactPending={impactQ.isPending}
          impactError={impactQ.isError ? impactQ.error : null}
          units={unitsQ.data}
          gaps={gaps}
        />

        <StoryStrip story={story} problem={messagesProblem} metrics={metrics} incidentId={DEMO_INCIDENT_ID} />

        <section aria-labelledby="details-h" className="space-y-4 border-t border-hairline pt-10">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h2 id="details-h" className="text-xl leading-7 font-semibold tracking-[-0.01em] text-ink">
              Operations detail
            </h2>
            <p className="text-xs leading-5 text-steel">Replay, approval and team panels use demo data. Live panels read the National Weather Service feed.</p>
          </div>

          <OverviewMetrics
            incidentId={DEMO_INCIDENT_ID}
            feed={{ counts, state: queryState(feedQ), stale: Boolean(feedQ.data && (feedQ.data.stale || feedQ.data.dataMode === "stale")) }}
            gap={{ summary: realGapSummary(gapQ.data), state: queryState(gapQ) }}
            gaps={{ value: gaps, state: impactQ.isPending ? "loading" : gaps ? "ready" : "error" }}
            messages={messages.length > 0 ? messages : null}
          />

          <div className="grid items-start gap-4 lg:grid-cols-12">
            <div className="grid min-w-0 gap-4 lg:col-span-7">
              <IncidentsPanel feed={feed} replay={alertQ.data?.alert} replayId={DEMO_INCIDENT_ID} drafts={drafts} now={now} />
              <VerificationPanel messages={messages} problem={messagesProblem} incidentId={DEMO_INCIDENT_ID} />
              <WarningActivityPanel feed={feed} now={now} />
            </div>
            <div className="grid min-w-0 gap-4 lg:col-span-5">
              <ReplayMapFigure alertId={DEMO_INCIDENT_ID} alert={alertQ.data?.alert} units={unitsQ.data} />
              <GapsPanel impact={impact} gaps={gaps} pending={impactQ.isPending} error={impactQ.isError ? impactQ.error : null} languageGroups={languageGroups} incidentId={DEMO_INCIDENT_ID} />
              <ApprovalsPanel messages={messages} orgId={orgId} incidentId={DEMO_INCIDENT_ID} />
              <TeamActivityPanel orgId={orgId} incidentId={DEMO_INCIDENT_ID} />
              {operations ? (
                <section aria-labelledby="ops-h" className="px-1 pt-1">
                  <h3 id="ops-h" className="text-xs leading-4 font-medium text-steel">
                    When to use it
                  </h3>
                  <p className="mt-1.5 max-w-[65ch] text-xs leading-5 text-steel">{operations}</p>
                </section>
              ) : null}
            </div>
          </div>
        </section>
      </PageBody>
    </>
  );
}
