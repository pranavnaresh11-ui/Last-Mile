import type { TimelineEntry } from "@/components/common/Timeline";
import type { IncidentEvent } from "@/stores/incidentLog";
import { describeEvent, formatET, type EventContext } from "./logic";
import { Hash } from "./parts";

/** Session events as timeline entries, in the order given. Sample people are labeled DEMO DATA. */
export function timelineEntries(events: IncidentEvent[], ctx: EventContext, opts: { hash?: boolean } = {}): TimelineEntry[] {
  return events.map((e) => {
    const view = describeEvent(e, ctx);
    return {
      id: e.id,
      title: view.title,
      body: view.body,
      time: formatET(e.at, { seconds: true, year: false }) ?? undefined,
      dateTime: e.at,
      actor: view.actor ? (view.actorIsSample ? `as ${view.actor}` : view.actor) : undefined,
      status: view.status ?? undefined,
      demo: view.actorIsSample,
      badges: opts.hash && e.textHash ? <Hash value={e.textHash} /> : undefined,
    };
  });
}
