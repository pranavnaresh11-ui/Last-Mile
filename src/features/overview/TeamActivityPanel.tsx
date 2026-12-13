"use client";

import { DEMO_ACTIVITY, demoMember, demoOrg } from "@/demo";
import { DemoBadge } from "@/components/common/DemoBadge";
import { EmptyState } from "@/components/common/EmptyState";
import { Panel, PanelBody, PanelFooter, PanelHeader } from "@/components/common/Panel";
import { Timeline, type TimelineEntry } from "@/components/common/Timeline";
import { minutesAgoLabel } from "./time";

/**
 * Team activity. SAMPLE data (src/demo): invented people and an invented order of events around the real
 * replay. It never states a check result, a count or a delivery, and it is labeled DEMO DATA.
 */
export function TeamActivityPanel({ orgId, incidentId }: { orgId: string; incidentId: string }) {
  const org = demoOrg(orgId);
  const entries: TimelineEntry[] = DEMO_ACTIVITY.filter((a) => a.incidentId === incidentId)
    .map((a) => ({ a, actor: demoMember(a.actorId) }))
    .filter(({ a, actor }) => a.actorId === null || actor?.orgId === org.id)
    .sort((x, y) => x.a.minutesAgo - y.a.minutesAgo)
    .map(({ a, actor }) => ({
      id: a.id,
      title: a.summary,
      time: minutesAgoLabel(a.minutesAgo),
      actor: actor ? `${actor.name}, ${actor.title}` : "Last Mile",
    }));

  return (
    <Panel aria-labelledby="team-h">
      <PanelHeader id="team-h" title="Team activity" description={org.shortName} badges={<DemoBadge size="xs" />} />
      <PanelBody>
        {entries.length === 0 ? (
          <EmptyState compact title="No sample activity for this organization" />
        ) : (
          <Timeline label="Team activity (sample data)" entries={entries} />
        )}
      </PanelBody>
      <PanelFooter>
        <span>Sample people and events for the demonstration. There are no accounts in this build.</span>
      </PanelFooter>
    </Panel>
  );
}
