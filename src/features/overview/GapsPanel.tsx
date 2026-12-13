import Link from "next/link";
import { ArrowRight, CalendarClock, CircleOff } from "lucide-react";
import type { ImpactResult } from "@/contracts";
import { DemoBadge } from "@/components/common/DemoBadge";
import { ErrorState } from "@/components/common/ErrorState";
import { formatCount, SMALL_COUNT } from "@/components/common/EstimateText";
import { LoadingRows } from "@/components/common/LoadingRows";
import { Panel, PanelBody, PanelFooter, PanelHeader } from "@/components/common/Panel";
import { StatusBadge } from "@/components/common/StatusBadge";
import { FLAG_TEXT } from "@/features/alert/labels";
import { routes } from "@/lib/routes";
import { cn } from "cn";
import type { Gaps, GapRow } from "./data";
import type { LanguageGroup } from "./messages";

function DraftState({ group }: { group: LanguageGroup }) {
  if (group.ready.length > 0) {
    return (
      <StatusBadge status="pass" variant="inline">
        {group.ready.length} of {group.messages.length} drafts passed automated checks
      </StatusBadge>
    );
  }
  if (group.needsHuman.length > 0) {
    return (
      <StatusBadge status="pending" variant="inline">
        {group.needsHuman.length} of {group.messages.length} drafts need human review
      </StatusBadge>
    );
  }
  return (
    <StatusBadge status="blocked" variant="inline">
      All {group.messages.length} drafts blocked
    </StatusBadge>
  );
}

function Row({ row, group, incidentId }: { row: GapRow; group: LanguageGroup | undefined; incidentId: string }) {
  const noTemplate = row.flag === "no_template";
  const Flag = noTemplate ? CircleOff : CalendarClock;
  const body = (
    <>
      <span className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 truncate text-[0.8125rem] leading-5 font-medium text-ink">{row.name}</span>
        <span className="tabular shrink-0 text-[0.8125rem] leading-5 text-ink">
          {row.estimate.estimate < SMALL_COUNT ? `${formatCount(row.estimate.low)} to ${formatCount(row.estimate.high)}` : `≈ ${formatCount(row.estimate.estimate)}`}
        </span>
      </span>
      <span aria-hidden className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-well">
        <span className={cn("block h-full rounded-full", noTemplate ? "bg-signal" : "bg-steel/55")} style={{ width: `${Math.max(2, row.share * 100)}%` }} />
      </span>
      <span className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs leading-4 text-steel">
        <span className={cn("inline-flex items-center gap-1", noTemplate && "text-signal")}>
          <Flag aria-hidden className="size-3" />
          <span className={noTemplate ? "text-ink" : undefined}>{FLAG_TEXT[row.flag]}</span>
        </span>
        {group ? <DraftState group={group} /> : null}
      </span>
    </>
  );
  const cls = "block px-4 py-2.5";
  return (
    <li data-testid={`gap-${row.code}`}>
      {row.supportedByLastMile ? (
        <Link href={routes.translate(incidentId, { lang: row.code, format: "wea360", mode: "demo" })} className={cn(cls, "transition-colors duration-fast hover:bg-well/50 focus-visible:outline-offset-[-2px]")}>
          {body}
        </Link>
      ) : (
        <div className={cls}>{body}</div>
      )}
    </li>
  );
}

/**
 * Communication gaps: the largest language communities in the replay area that phone alerts do not carry,
 * with what the FCC plans for each and where our own drafts stand. Estimates from /api/impact.
 */
export function GapsPanel({
  impact,
  gaps,
  pending,
  error,
  languageGroups,
  incidentId,
}: {
  impact: ImpactResult | undefined;
  gaps: Gaps | null;
  pending: boolean;
  error: unknown;
  languageGroups: LanguageGroup[];
  incidentId: string;
}) {
  return (
    <Panel aria-labelledby="gaps-h">
      <PanelHeader id="gaps-h" title="Communication gaps" description="Largest communities phone alerts do not carry, in the replay area" badges={<DemoBadge size="xs" />} />
      <PanelBody flush>
        {pending ? (
          <LoadingRows rows={5} label="Loading language estimates" />
        ) : !gaps || gaps.rows.length === 0 ? (
          <div className="p-3">
            <ErrorState error={error ?? new Error("The server returned no language estimates for this area.")} title="Language estimates could not be loaded" />
          </div>
        ) : (
          <ul className="divide-y divide-hairline">
            {gaps.rows.map((row) => (
              <Row key={row.code} row={row} group={languageGroups.find((g) => g.code === row.code)} incidentId={incidentId} />
            ))}
          </ul>
        )}
      </PanelBody>
      {gaps && impact ? (
        <PanelFooter>
          <span>
            Estimated people who speak English less than &ldquo;very well&rdquo;, {impact.dataVintage}. Estimates, not counts.
          </span>
          <Link href={routes.incident(incidentId, { mode: "demo" })} className="inline-flex items-center gap-1 text-ink hover:underline">
            All {gaps.notCarried} languages <ArrowRight aria-hidden className="size-3" />
          </Link>
        </PanelFooter>
      ) : null}
    </Panel>
  );
}
