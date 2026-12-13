import { DemoBadge } from "@/components/common/DemoBadge";
import { formatCount } from "@/components/common/EstimateText";
import { MetricStrip, MetricTile, type MetricState } from "@/components/common/MetricTile";
import { StatusBadge } from "@/components/common/StatusBadge";
import type { GapSummary } from "@/contracts";
import { routes } from "@/lib/routes";
import type { FeedCounts, Gaps } from "./data";
import { pipelineCounts, sortMessages, type MessageSummary } from "./messages";

export interface OverviewMetricsProps {
  incidentId: string;
  feed: { counts: FeedCounts | null; state: MetricState; stale: boolean };
  /** The server's live gap summary; null while loading or when it is not a real computation. */
  gap: { summary: GapSummary | null; state: MetricState };
  gaps: { value: Gaps | null; state: MetricState };
  /** The replay drafts; null when the server could not load them. */
  messages: MessageSummary[] | null;
}

/**
 * Six numbers, each real and each a link to its detail. Two come from the live National Weather Service
 * feed; four describe the Hurricane Ida replay and sit under its DEMO DATA label.
 */
export function OverviewMetrics({ incidentId, feed, gap, gaps, messages }: OverviewMetricsProps) {
  const g = gap.summary;
  const gapMeasured = g !== null && g.alertsWithImpact > 0;
  const ordered = messages ? sortMessages(messages) : [];
  const c = messages ? pipelineCounts(messages) : null;
  const draftState: MetricState = c ? "ready" : "error";
  /** The first draft with that verdict, or the workspace index when there is none. */
  const draftHref = (...verdicts: MessageSummary["verdict"][]) => {
    const m = ordered.find((x) => verdicts.includes(x.verdict));
    return m ? routes.translate(incidentId, { lang: m.languageCode, format: m.format, mode: "demo" }) : routes.translateIndex({ incident: incidentId });
  };

  return (
    <section aria-labelledby="numbers-h" className="grid gap-x-4 gap-y-5 xl:grid-cols-3">
      <h2 id="numbers-h" className="sr-only">
        Key numbers
      </h2>
      <div className="min-w-0">
        <h3 className="mb-2 flex items-center gap-2">
          <span className="eyebrow">Live now</span>
          {feed.stale ? <StatusBadge status="stale">Stale feed</StatusBadge> : null}
        </h3>
        <MetricStrip columns={2}>
          <MetricTile
            label="Active warnings"
            state={feed.state}
            value={feed.counts ? formatCount(feed.counts.total) : undefined}
            detail={feed.counts ? `${formatCount(feed.counts.phoneAlertTypes)} phone-alert types · ${formatCount(feed.counts.severeOrWorse)} severe or extreme` : undefined}
            href={routes.incidents({ mode: "live" })}
          />
          <MetricTile
            label="Estimated people affected"
            state={gap.state === "ready" && !gapMeasured ? "not_measured" : gap.state}
            emptyText={g && g.activeAlertsConsidered === 0 ? "No phone-alert warning is active" : "No estimate for the active warnings"}
            value={g ? `≈ ${formatCount(g.lepOtherThanSpanish.estimate)}` : undefined}
            detail={g ? `language-access needs, not Spanish · ${g.alertsWithImpact} of ${g.activeAlertsConsidered} warnings` : undefined}
            href={routes.map({ mode: "live" })}
          />
        </MetricStrip>
      </div>
      <div className="min-w-0 xl:col-span-2">
        <h3 className="mb-2 flex items-center gap-2">
          <span className="eyebrow">Hurricane Ida replay</span>
          <DemoBadge size="xs" />
        </h3>
        <MetricStrip columns={4}>
          <MetricTile
            label="Languages needing attention"
            state={gaps.state}
            value={gaps.value ? formatCount(gaps.value.notCarried) : undefined}
            detail={gaps.value ? `${gaps.value.noTemplate} with no FCC template` : undefined}
            href={routes.incident(incidentId, { mode: "demo" })}
          />
          <MetricTile
            label="Awaiting human review"
            state={draftState}
            value={c?.needsHuman}
            tone={c && c.needsHuman > 0 ? "hazard" : "default"}
            detail={c ? `of ${c.total} drafts · the checks asked for a person` : undefined}
            href={draftHref("needs_human", "unsigned")}
          />
          <MetricTile
            label="Ready for export"
            state={draftState}
            value={c?.ready}
            tone={c && c.ready > 0 ? "sage" : "default"}
            detail={c ? `of ${c.total} drafts · passed automated checks` : undefined}
            href={draftHref("ready")}
          />
          <MetricTile
            label="Blocked by checks"
            state={draftState}
            value={c?.blocked}
            tone={c && c.blocked > 0 ? "crimson" : "default"}
            detail={c ? `of ${c.total} drafts · export blocked` : undefined}
            href={draftHref("blocked")}
          />
        </MetricStrip>
      </div>
    </section>
  );
}
