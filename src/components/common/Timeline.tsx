import { cn } from "cn";
import { DemoBadge } from "./DemoBadge";
import { StatusIcon, type StatusKind } from "./StatusBadge";

export interface TimelineEntry {
  id: string;
  title: React.ReactNode;
  /** Longer text under the title. */
  body?: React.ReactNode;
  /** Already formatted time, shown in Geist Mono. Pass an ISO string in dateTime for <time>. */
  time?: string;
  dateTime?: string;
  /** Who did it. Omit for system events. */
  actor?: string;
  /** Drives the rail icon. Defaults to a neutral dot. */
  status?: StatusKind;
  /** A custom rail icon (lucide element) instead of the status icon. */
  icon?: React.ReactNode;
  /** True when the entry comes from src/demo/**: it gets a DEMO DATA label. */
  demo?: boolean;
  /** Extra chips after the title: StatusBadge, version tag. */
  badges?: React.ReactNode;
}

/**
 * Vertical event rail for incident timelines, audit history and activity feeds.
 * Entries are rendered in the order given (pass newest first for feeds, oldest first for incident history).
 */
export function Timeline({ entries, className, label }: { entries: TimelineEntry[]; className?: string; /** Accessible name for the list. */ label: string }) {
  return (
    <ol aria-label={label} className={cn("relative", className)}>
      {entries.map((e, i) => (
        <li key={e.id} className="relative flex gap-3 pb-4 last:pb-0">
          {i < entries.length - 1 ? <span aria-hidden className="absolute top-6 bottom-0 left-[0.6875rem] w-px bg-hairline" /> : null}
          <span className="relative z-[1] mt-0.5 flex size-[1.375rem] shrink-0 items-center justify-center rounded-full border border-hairline bg-well">
            {e.icon ?? (e.status ? <StatusIcon status={e.status} className="size-3.5" /> : <span aria-hidden className="size-1.5 rounded-full bg-steel" />)}
          </span>
          <div className="min-w-0 flex-1 pt-px">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <p className="text-[0.8125rem] leading-5 text-ink">{e.title}</p>
              {e.badges}
              {e.demo ? <DemoBadge size="xs" /> : null}
            </div>
            {e.body ? <div className="mt-0.5 text-xs leading-[1.125rem] text-steel">{e.body}</div> : null}
            {e.time || e.actor ? (
              <p className="mt-1 flex flex-wrap items-center gap-x-2 text-[0.6875rem] text-steel">
                {e.time ? (
                  <time className="mono" dateTime={e.dateTime}>
                    {e.time}
                  </time>
                ) : null}
                {e.actor ? <span>{e.actor}</span> : null}
              </p>
            ) : null}
          </div>
        </li>
      ))}
    </ol>
  );
}
