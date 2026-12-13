"use client";

import { Clock } from "lucide-react";
import { useTimelineStore, type TimelineEvent, type TimelineTone } from "@/stores/timeline";

const DOT: Record<TimelineTone, string> = {
  pass: "bg-lm-pass",
  fail: "bg-lm-severity",
  warn: "bg-lm-warning",
  neutral: "bg-muted-foreground",
};

const EMPTY: TimelineEvent[] = [];

function shortTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

/**
 * Incident timeline (BUILD_SPEC 16.4): vertical list of what happened in THIS browser session
 * for this alert (impact computed, compose attempts, checks, edits that closed export, exports).
 */
export function IncidentTimeline({ alertId }: { alertId: string }) {
  const events = useTimelineStore((s) => s.byAlert[alertId] ?? EMPTY);
  const clear = useTimelineStore((s) => s.clear);

  return (
    <section aria-labelledby="timeline-h" className="space-y-3 rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Clock aria-hidden className="size-4 text-muted-foreground" />
          <h2 id="timeline-h" className="text-base font-semibold">
            Session timeline
          </h2>
        </div>
        {events.length > 0 ? (
          <button
            type="button"
            onClick={() => clear(alertId)}
            className="text-xs text-muted-foreground underline hover:text-foreground"
          >
            Clear session log
          </button>
        ) : null}
      </div>
      <p className="text-xs text-muted-foreground">
        Records activity for this alert in this browser session only (not stored on a server).
      </p>
      <div aria-live="polite" data-testid="incident-timeline">
        {events.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No session activity recorded for this alert yet. Impact estimates, draft attempts, checks, edits that close export, and export
            attempts appear here as you work.
          </p>
        ) : (
          <ol className="relative space-y-3 border-l border-border pl-4">
            {events.map((e) => (
              <li key={e.id} className="relative space-y-0.5 text-sm">
                <span
                  aria-hidden
                  className={`absolute -left-[21px] top-1.5 size-2.5 rounded-full border-2 border-card ${DOT[e.tone]}`}
                />
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span className="font-medium">{e.title}</span>
                  <time dateTime={e.at} className="tabular text-xs text-muted-foreground">
                    {shortTime(e.at)}
                  </time>
                </div>
                <p className="text-xs text-muted-foreground">{e.detail}</p>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
