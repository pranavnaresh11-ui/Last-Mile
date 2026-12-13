"use client";

import { ArrowRight, ChevronRight, PenLine } from "lucide-react";
import type { Estimate, ImpactResult } from "@/contracts";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { SMALL_COUNT, formatCount } from "@/components/common/EstimateText";
import { LoadingLines } from "@/components/common/LoadingRows";
import { MetricStrip, MetricTile } from "@/components/common/MetricTile";
import { DetailList, DetailRow } from "@/components/common/Panel";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { householdsView, percent, tableUsedLabel } from "@/features/alert/labels";
import { PREPARE_GAP_THRESHOLD } from "../config";
import { gapFlag } from "../logic";
import { Callout, SimulatedTag, StepSection } from "./parts";

/** An estimate split for a metric tile: the point value (or the range for small counts) and the range line. */
function tileParts(e: Estimate): { value: string; detail: string } {
  if (e.estimate < SMALL_COUNT) return { value: `${formatCount(e.low)} to ${formatCount(e.high)}`, detail: "small count, shown as a range" };
  return { value: `≈ ${formatCount(e.estimate)}`, detail: `range ${formatCount(e.low)} to ${formatCount(e.high)}` };
}

export function ImpactStep({
  closed,
  impact,
  loading,
  error,
  onRetry,
  onBack,
  onNext,
}: {
  closed: boolean;
  impact: ImpactResult | undefined;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  onBack: () => void;
  onNext: () => void;
}) {
  if (!closed) {
    return (
      <EmptyState
        icon={PenLine}
        title="No area to estimate yet"
        action={
          <Button size="sm" variant="outline" onClick={onBack}>
            Back to the scenario
          </Button>
        }
      >
        Close a shape on the map, or pick a sample area in the Scenario step. The estimate comes from Census data for that shape.
      </EmptyState>
    );
  }
  if (error) {
    return (
      <ErrorState
        error={error}
        title="The impact estimate could not be loaded"
        action={
          <Button size="sm" variant="outline" onClick={onRetry}>
            Try again
          </Button>
        }
      />
    );
  }
  if (loading || !impact) {
    return (
      <div className="space-y-4" aria-busy="true">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-10 w-48" />
        <LoadingLines lines={3} />
        <Skeleton className="h-36 w-full rounded-xl" />
      </div>
    );
  }
  if (impact.level === "none") {
    return (
      <div className="space-y-4">
        <Callout tone="warn" title="No estimate for this area">
          <p>Census data in this build does not cover this shape, so no population figure is shown.</p>
          {impact.warnings.map((w) => (
            <p key={w}>{w}</p>
          ))}
        </Callout>
        <Button size="sm" variant="outline" onClick={onBack}>
          Back to the scenario
        </Button>
      </div>
    );
  }

  const t = impact.totals;
  const head = t.lepOtherThanSpanish;
  const small = head.estimate < SMALL_COUNT;
  const flag = gapFlag(impact);
  const gap = percent(impact.templateGapShare);
  const hh = householdsView(impact);
  const pop = tileParts(t.population5plus);
  const all = tileParts(t.lepAll);
  const es = tileParts(t.lepSpanish);
  const none = tileParts(t.lepNoFccTemplate);

  return (
    <div className="space-y-6">
      <section aria-labelledby="sim-impact-h" className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <SimulatedTag>Simulated area</SimulatedTag>
          {impact.level === "county" ? <StatusBadge status="warn">County estimate: lower precision</StatusBadge> : null}
          <span className="mono text-[0.6875rem] text-steel">{impact.dataVintage}</span>
        </div>
        <h2 id="sim-impact-h" className="text-[0.8125rem] leading-5 font-semibold text-ink">
          Who a warning for this area may not reach
        </h2>
        <p data-testid="sim-headline" className="leading-snug">
          <span className="tabular block text-[2.5rem] leading-[1.05] font-semibold tracking-[-0.03em] text-ink">{small ? `${formatCount(head.low)} to ${formatCount(head.high)}` : `≈ ${formatCount(head.estimate)}`}</span>
          <span className="mt-1.5 block text-[0.8125rem] leading-5 text-steel">
            estimated people with potential language-access needs who speak a language other than English or Spanish
            {small ? null : (
              <>
                {" "}
                <span className="tabular whitespace-nowrap text-ink">
                  (range {formatCount(head.low)} to {formatCount(head.high)})
                </span>
              </>
            )}
            . Phone alerts are currently issued in English and Spanish.
          </span>
        </p>
      </section>

      {flag ? (
        <Callout tone="warn" role="status" title="Language gap">
          <p>{flag.replace(/^Language gap:\s*/, "")}</p>
          <p className="text-xs leading-4">Shown when the largest language with no FCC template has more than {formatCount(PREPARE_GAP_THRESHOLD)} people in the area.</p>
        </Callout>
      ) : (
        <p className="text-xs leading-4 text-steel">
          No language-gap flag: no language without an FCC template has more than {formatCount(PREPARE_GAP_THRESHOLD)} people in this area.
        </p>
      )}

      <StepSection title="Breakdown" description='People 5 and older. "Potential language-access needs" means they speak English less than "very well".'>
        <MetricStrip columns={2} className="xl:grid-cols-2">
          <MetricTile label="People 5 and older" value={pop.value} detail={pop.detail} />
          <MetricTile label="Potential language-access needs" value={all.value} detail={all.detail} />
          <MetricTile label="Of those, Spanish" value={es.value} detail={`${es.detail} · carried by phone alerts`} />
          <MetricTile label="Of those, no FCC template" value={none.value} detail={gap ? `${none.detail} · ${gap} of non-Spanish` : none.detail} tone="hazard" />
        </MetricStrip>
        <p data-testid="households" className="text-[0.8125rem] leading-5 text-steel">
          {hh.kind === "total" ? (
            <>
              <span className="tabular text-ink">{hh.limited}</span> limited-English households, of <span className="tabular text-ink">{hh.total}</span> households in this area (all languages together).
            </>
          ) : (
            <>Limited-English households: not available for this area.{hh.warning ? ` ${hh.warning}` : ""}</>
          )}
        </p>
      </StepSection>

      <StepSection title="How this was estimated">
        <DetailList className="rounded-lg border border-hairline px-3">
          <DetailRow label="Area drawn" mono>
            {impact.polygonAreaKm2.toFixed(1)} km²
          </DetailRow>
          <DetailRow label={impact.level === "county" ? "Counties intersected" : "Census tracts intersected"} mono>
            {formatCount(impact.unitsIntersected)}
          </DetailRow>
          <DetailRow label="Method">{tableUsedLabel(impact.tableUsed)}</DetailRow>
          <DetailRow label="Data" mono>
            {impact.dataVintage}
          </DetailRow>
        </DetailList>
        <details className="group/limits rounded-lg border border-hairline">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 px-3 py-2 text-xs font-medium text-ink [&::-webkit-details-marker]:hidden">
            <ChevronRight aria-hidden className="size-3.5 text-steel transition-transform duration-fast group-open/limits:rotate-90" />
            Limits of this estimate
          </summary>
          <ul className="space-y-2 border-t border-hairline px-3 py-2.5 text-xs leading-5 text-steel">
            <li>{impact.disclaimer}</li>
            {impact.warnings
              .filter((w) => hh.kind !== "unavailable" || w !== hh.warning)
              .map((w) => (
                <li key={w}>{w}</li>
              ))}
          </ul>
        </details>
      </StepSection>

      <div className="flex items-center justify-end gap-3 border-t border-hairline pt-4">
        <Button size="sm" onClick={onNext}>
          Explore languages
          <ArrowRight aria-hidden />
        </Button>
      </div>
    </div>
  );
}
