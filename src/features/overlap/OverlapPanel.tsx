"use client";

import Link from "next/link";
import { useState } from "react";
import { ExternalLink, Layers, TriangleAlert } from "lucide-react";
import { ErrorState } from "@/components/common/ErrorState";
import { LimitationNote } from "@/components/common/LimitationNote";
import { Skeleton } from "@/components/ui/skeleton";
import { absoluteTime } from "@/features/alerts/filter";
import type { ActionConflict, ActionCue } from "./actions";
import { overlapHeading, overlapHow, severityLine, timeWindow } from "./labels";
import type { AlertOverlapsResponse, OverlapItemView } from "./schema";
import { useAlertOverlaps } from "./useOverlaps";

const SHOW_FIRST = 6;

function Cues({ cues, none }: { cues: ActionCue[]; none: string }) {
  if (cues.length === 0) return <span className="text-muted-foreground">{none}</span>;
  return (
    <ul className="flex flex-wrap gap-1">
      {cues.map((c) => (
        <li key={c.ruleId} className="rounded border border-border px-1.5 py-0.5 text-xs" title={c.context}>
          {c.label} <span className="text-muted-foreground">(&ldquo;{c.phrase}&rdquo;)</span>
        </li>
      ))}
    </ul>
  );
}

function Instruction({ text, note }: { text: string | null; note: string | null }) {
  if (!text) return <span className="text-muted-foreground">{note ? "Not in this record." : "This alert gives no instruction text."}</span>;
  return (
    <details>
      <summary className="cursor-pointer text-xs text-lm-accent">Show full instruction</summary>
      <p className="mt-1 text-xs whitespace-pre-line">{text}</p>
    </details>
  );
}

function ConflictNote({ conflicts }: { conflicts: ActionConflict[] }) {
  if (conflicts.length === 0) return null;
  return (
    <div role="note" className="rounded-md border border-lm-warning/60 bg-lm-warning/10 p-2 text-sm">
      <p className="flex items-center gap-1.5 font-semibold text-lm-warning">
        <TriangleAlert aria-hidden className="size-4" /> Possible conflicting instructions (rules-only word match)
      </p>
      <ul className="mt-1 space-y-1">
        {conflicts.map((c) => (
          <li key={c.ruleId}>
            {c.explain}
            <span className="block text-xs text-muted-foreground">
              This alert: &ldquo;{c.thisCue.context}&rdquo; Other alert: &ldquo;{c.otherCue.context}&rdquo;
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-1 text-xs text-muted-foreground">Words were matched, not meaning. Read both instructions; a person decides.</p>
    </div>
  );
}

function Compare({ self, selfCues, item, mode }: { self: AlertOverlapsResponse["self"]; selfCues: ActionCue[]; item: OverlapItemView; mode: "live" | "demo" }) {
  const o = item.alert;
  const rows: { label: string; a: React.ReactNode; b: React.ReactNode }[] = [
    { label: "Event", a: self.event, b: o.event },
    { label: "Severity / urgency / certainty", a: severityLine(self), b: severityLine(o) },
    { label: "In effect", a: timeWindow(self.start, self.end), b: timeWindow(o.start, o.end) },
    { label: "Area", a: self.areaDesc || "Not given", b: o.areaDesc || "Not given" },
    {
      label: "Protective actions found",
      a: <Cues cues={selfCues} none="None of the listed action words" />,
      b: <Cues cues={item.cues} none={o.instruction ? "None of the listed action words" : "No instruction text"} />,
    },
    { label: "Instruction", a: <Instruction text={self.instruction} note={self.note} />, b: <Instruction text={o.instruction} note={o.note} /> },
  ];
  const otherHref = o.origin === "live" ? `/alerts/${encodeURIComponent(o.id)}?mode=${mode}` : null;
  return (
    <li className="space-y-2 rounded-lg border border-border bg-card p-3" data-testid="overlap-item">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-semibold">
          {otherHref ? (
            <Link href={otherHref} className="underline-offset-2 hover:underline">
              {o.event}
            </Link>
          ) : (
            o.event
          )}
        </h3>
        <a href={o.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-xs underline">
          Source <ExternalLink aria-hidden className="size-3" />
        </a>
      </div>
      <p className="text-sm text-muted-foreground">{overlapHow(item)}</p>
      <ConflictNote conflicts={item.conflicts} />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[32rem] text-left text-sm">
          <caption className="sr-only">
            {self.event} compared with {o.event}
          </caption>
          <thead>
            <tr className="border-b border-border text-xs text-muted-foreground">
              <th scope="col" className="w-40 py-1 pr-2 font-medium">
                <span className="sr-only">Field</span>
              </th>
              <th scope="col" className="py-1 pr-2 font-medium">This alert</th>
              <th scope="col" className="py-1 font-medium">Overlapping alert</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label} className="border-b border-border/60 align-top last:border-0">
                <th scope="row" className="py-1.5 pr-2 text-xs font-medium text-muted-foreground">
                  {r.label}
                </th>
                <td className="py-1.5 pr-2">{r.a}</td>
                <td className="py-1.5">{r.b}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {o.note ? <LimitationNote className="text-xs">{o.note}</LimitationNote> : null}
    </li>
  );
}

function ItemList({ data, items, mode, label }: { data: AlertOverlapsResponse; items: OverlapItemView[]; mode: "live" | "demo"; label: string }) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, SHOW_FIRST);
  return (
    <>
      <ul className="space-y-3" aria-label={label}>
        {shown.map((item) => (
          <Compare key={item.alert.id} self={data.self} selfCues={data.selfCues} item={item} mode={mode} />
        ))}
      </ul>
      {items.length > SHOW_FIRST ? (
        <button type="button" className="text-sm text-lm-accent underline" onClick={() => setAll((v) => !v)}>
          {all ? `Show the first ${SHOW_FIRST}` : `Show all ${items.length}`}
        </button>
      ) : null}
    </>
  );
}

/** Overlapping alerts (Planned item, now built): other alerts covering the same area, compared side by side. */
export function OverlapPanel({ id, mode }: { id: string; mode: "live" | "demo" }) {
  const q = useAlertOverlaps(id, mode);
  const data = q.data;
  const conflicts = data ? data.confirmed.filter((i) => i.conflicts.length > 0).length : 0;
  return (
    <section aria-labelledby="overlap-h" className="space-y-3 rounded-lg border border-border p-4" aria-busy={q.isPending}>
      <h2 id="overlap-h" className="flex items-center gap-2 text-lg font-semibold">
        <Layers aria-hidden className="size-5" />
        {data ? overlapHeading(data.confirmed.length) : "Overlapping alerts"}
      </h2>
      {q.isPending ? (
        <Skeleton className="h-24 w-full" />
      ) : q.isError || !data ? (
        <ErrorState error={q.error} title="Overlapping alerts could not be compared" />
      ) : (
        <>
          <p className="text-sm text-muted-foreground" data-testid="overlap-summary">
            Compared with {data.candidatesScanned} {data.comparedWith} at {absoluteTime(data.checkedAt)}.
            {data.confirmed.length > 0
              ? ` ${conflicts === 0 ? "No" : conflicts} possible instruction conflict${conflicts === 1 ? "" : "s"} found by the word rules.`
              : ""}
          </p>
          {data.confirmed.length > 0 ? <ItemList data={data} items={data.confirmed} mode={mode} label="Overlapping alerts" /> : null}
          {data.possible.length > 0 ? (
            <details className="rounded-md border border-dashed border-border p-3">
              <summary className="cursor-pointer text-sm font-medium">
                {data.possible.length} more alert{data.possible.length === 1 ? "" : "s"} may overlap (same county; areas not compared)
              </summary>
              <div className="mt-3">
                <ItemList data={data} items={data.possible} mode={mode} label="Alerts that may overlap" />
              </div>
            </details>
          ) : null}
          {data.notes.map((n) => (
            <LimitationNote key={n}>{n}</LimitationNote>
          ))}
          <LimitationNote>
            Instruction conflicts are flagged by matching protective-action words from the must-preserve list (evacuate, take shelter,
            higher ground, lowest floor, do not travel). This is not a reading of meaning and can miss or over-flag conflicts.
          </LimitationNote>
        </>
      )}
    </section>
  );
}
