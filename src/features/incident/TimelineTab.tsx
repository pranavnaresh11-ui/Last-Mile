"use client";

import { useMemo, useState } from "react";
import { EmptyState } from "@/components/common/EmptyState";
import { Panel, PanelBody, PanelHeader } from "@/components/common/Panel";
import { SegmentedControl } from "@/components/common/SegmentedControl";
import { Timeline } from "@/components/common/Timeline";
import { CATEGORY_LABEL, EVENT_CATEGORY, type EventCategory } from "./logic";
import { timelineEntries } from "./timelineEntries";
import type { IncidentData } from "./useIncidentData";

type Filter = "all" | EventCategory;

const OPTIONS: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "warning", label: CATEGORY_LABEL.warning },
  { value: "analysis", label: CATEGORY_LABEL.analysis },
  { value: "messages", label: CATEGORY_LABEL.messages },
  { value: "reviews", label: CATEGORY_LABEL.reviews },
  { value: "exports", label: CATEGORY_LABEL.exports },
  { value: "team", label: CATEGORY_LABEL.team },
];

export function TimelineTab({ data }: { data: IncidentData }) {
  const [filter, setFilter] = useState<Filter>("all");

  const filtered = useMemo(() => {
    const list = filter === "all" ? data.events : data.events.filter((e) => EVENT_CATEGORY[e.kind] === filter);
    return [...list].reverse();
  }, [data.events, filter]);

  const entries = useMemo(() => timelineEntries(filtered, data.ctx, { hash: true }), [filtered, data.ctx]);

  return (
    <Panel aria-labelledby="timeline-tab-h">
      <PanelHeader
        id="timeline-tab-h"
        title="Incident timeline"
        description="Real server responses and session actions recorded in chronological order (newest first)."
        actions={<SegmentedControl<Filter> label="Filter timeline" value={filter} onChange={setFilter} options={OPTIONS} />}
      />
      <PanelBody>
        {entries.length === 0 ? (
          <EmptyState compact title="No events recorded for this filter">
            Actions you take (impact lookups, draft checks, edits, review decisions, exports) appear here automatically.
          </EmptyState>
        ) : (
          <Timeline label="Incident event timeline" entries={entries} />
        )}
      </PanelBody>
    </Panel>
  );
}
