"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useState } from "react";
import { ArrowRight, ChevronRight, Map as MapIcon } from "lucide-react";
import type { AlertDetail, ImpactResult, ImpactUnitsResponse } from "@/contracts";
import { formatCount } from "@/components/common/EstimateText";
import { Skeleton } from "@/components/ui/skeleton";
import { buttonVariants } from "@/components/ui/button";
import { LEP_SHARE_COLORS, legendItems } from "@/features/map/shading";
import { percent } from "@/features/alert/labels";
import { describeError } from "@/lib/client/api";
import { routes } from "@/lib/routes";
import { cn } from "cn";
import type { Gaps } from "./data";
import { etDateTime } from "./time";

const OverviewMap = dynamic(() => import("./OverviewMap"), {
  ssr: false,
  loading: () => <div className="absolute inset-0 animate-pulse bg-well/40 motion-reduce:animate-none" />,
});

export interface OverviewHeroProps {
  alertId: string;
  alert: AlertDetail | undefined;
  impact: ImpactResult | undefined;
  impactPending: boolean;
  impactError: unknown;
  units: ImpactUnitsResponse | undefined;
  gaps: Gaps | null;
}

function Legend({ hasCounties }: { hasCounties: boolean }) {
  const items = legendItems();
  return (
    <div className="space-y-1.5 text-[0.6875rem] leading-4 text-steel">
      <p className="text-ink">Share of residents with potential language-access needs</p>
      <div className="flex items-center gap-2">
        <span className="mono text-[0.625rem]">{items[0]?.label}</span>
        <span className="flex h-2 w-28 overflow-hidden rounded-sm" aria-hidden>
          {LEP_SHARE_COLORS.map((c) => (
            <span key={c} className="flex-1" style={{ background: c }} />
          ))}
        </span>
        <span className="mono text-[0.625rem]">{items[items.length - 1]?.label}</span>
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1">
        <li className="flex items-center gap-1.5">
          <span aria-hidden className="inline-block h-2.5 w-4 rounded-[2px] border-2 border-crimson bg-glow" />
          Warning area
        </li>
        {hasCounties ? (
          <li className="flex items-center gap-1.5">
            <span
              aria-hidden
              className="inline-block h-2.5 w-4 rounded-[2px] border border-dashed border-steel"
              style={{ backgroundImage: "repeating-linear-gradient(135deg, transparent 0 2px, color-mix(in oklab, var(--lm-offwhite) 55%, transparent) 2px 3px)" }}
            />
            County estimate (lower precision)
          </li>
        ) : null}
      </ul>
    </div>
  );
}

/**
 * The headline: how many people in the Hurricane Ida warning area the phone alert may not have reached
 * in a language they read well. Every figure comes from /api/impact; nothing here is typed in.
 */
export function OverviewHero({ alertId, alert, impact, impactPending, impactError, gaps }: OverviewHeroProps) {
  const ready = impact && impact.level !== "none" ? impact : null;
  const headline = ready?.totals.lepOtherThanSpanish ?? null;
  const gapShare = ready ? percent(ready.templateGapShare) : null;
  const sent = alert ? etDateTime(alert.sent) : null;
  const incidentHref = routes.incident(alertId, { mode: "demo" });

  return (
    <section aria-labelledby="hero-h" className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="min-w-0">
        <h2 id="hero-h" className="text-sm leading-5 font-medium text-steel">
          Hurricane Ida replay: who the warning may not have reached
        </h2>

        <div className="mt-4 min-h-[8.5rem]" aria-busy={impactPending}>
          {impactPending ? (
            <div role="status" aria-label="Loading the impact estimate" className="space-y-3">
              <Skeleton className="h-16 w-80 max-w-full" />
              <Skeleton className="h-4 w-full max-w-lg" />
            </div>
          ) : headline && ready ? (
            <>
              <p data-testid="headline-number" className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-ink">
                <span className="text-sm font-medium text-steel">About</span>
                <span className="text-[3.25rem] leading-none font-semibold tracking-tight tabular-nums sm:text-[4rem]">{formatCount(headline.estimate)}</span>
                <span className="text-xs whitespace-nowrap text-steel tabular-nums">
                  range {formatCount(headline.low)} to {formatCount(headline.high)}
                </span>
              </p>
              <p className="mt-4 max-w-[60ch] text-base leading-6 text-ink">
                people in the warning area may not understand an English or Spanish alert.
              </p>
              {gapShare ? (
                <p className="mt-2 max-w-[65ch] text-sm leading-5 text-steel">
                  <span data-testid="gap-share" className="font-mono font-medium text-ink tabular-nums">
                    {gapShare}
                  </span>{" "}
                  of them speak a language with no FCC template
                  {gaps ? (
                    <>
                      {" "}
                      (<span className="font-mono tabular-nums">{gaps.noTemplate}</span> of <span className="font-mono tabular-nums">{gaps.notCarried}</span> language groups phone alerts do not carry).
                    </>
                  ) : (
                    "."
                  )}
                </p>
              ) : null}
              <details className="group/more mt-3 max-w-[65ch] text-sm leading-5 text-steel">
                <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded-sm text-xs font-medium text-steel transition-colors duration-150 ease-out select-none hover:text-ink motion-reduce:transition-none [&::-webkit-details-marker]:hidden">
                  <ChevronRight aria-hidden className="size-3.5 transition-transform duration-150 ease-out group-open/more:rotate-90 motion-reduce:transition-none" />
                  Learn more about this estimate
                </summary>
                <p className="mt-2 pl-[1.125rem]">
                  Counted: people who speak English less than &ldquo;very well&rdquo; and speak a language other than Spanish. Phone alerts are currently issued in English and Spanish. Census estimates with 90% ranges, {ready.dataVintage}.
                  {ready.level === "county" ? " Part of the area uses county-level estimates (lower precision)." : ""} Census data measures spoken English ability, not
                  reading ability.
                </p>
              </details>
            </>
          ) : (
            <div role="alert" className="max-w-lg space-y-1">
              <p className="text-base font-medium text-ink">The replay estimate could not be loaded</p>
              <p className="text-sm leading-5 text-steel">{impactError ? describeError(impactError) : "The server returned no Census estimate for this area."}</p>
            </div>
          )}
        </div>
      </div>

      <section aria-labelledby="incident-card-h" className="rounded-lg border border-hairline bg-panel p-6">
        <p className="flex items-center gap-2 text-xs leading-4 text-steel">
          <span aria-hidden className="size-1.5 rounded-full bg-crimson" />
          Historical replay
        </p>
        <h3 id="incident-card-h" className="mt-2 text-base leading-6 font-medium text-ink">
          {alert ? alert.event : "Hurricane Ida flash flood warning"}
          {alert?.isEmergencyTag ? <span className="text-steel">, emergency tag</span> : null}
        </h3>
        <p className="mt-1 text-xs leading-5 text-steel">
          {alert ? (
            <>
              {sent ? (
                <time className="font-mono tabular-nums" dateTime={alert.sent}>
                  {sent}
                </time>
              ) : null}
              {sent ? " · " : null}
              {alert.senderName}
            </>
          ) : (
            "A real archived National Weather Service warning."
          )}
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Link href={incidentHref} className={cn(buttonVariants(), "flex-1")}>
            Open the replay <ArrowRight aria-hidden />
          </Link>
          <Link href={routes.map({ incident: alertId, mode: "demo" })} className={cn(buttonVariants({ variant: "outline" }), "flex-1")}>
            <MapIcon aria-hidden /> Explore the map
          </Link>
        </div>
      </section>
    </section>
  );
}

/** The replay area over Census tracts. Lives below the fold: context, not the headline. */
export function ReplayMapFigure({ alertId, alert, units }: Pick<OverviewHeroProps, "alertId" | "alert" | "units">) {
  const [styleNote, setStyleNote] = useState<string | null>(null);
  const hasCounties = Boolean(units?.units.features.some((f) => String(f.properties.geoid ?? "").length <= 5));
  return (
    <figure aria-label="Map of the Hurricane Ida warning area over Census tracts" className="flex flex-col overflow-hidden rounded-lg border border-hairline bg-canvas">
      <div className="relative min-h-[18rem] flex-1">
        {alert?.geometry ? (
          <OverviewMap polygon={alert.geometry} units={units?.units ?? null} className="absolute inset-0" onStyleNote={setStyleNote} />
        ) : (
          <div className="absolute inset-0 animate-pulse bg-well/40 motion-reduce:animate-none" />
        )}
        <Link
          href={routes.map({ incident: alertId, mode: "demo" })}
          className="absolute top-3 right-3 z-map inline-flex h-7 items-center gap-1.5 rounded-md border border-hairline bg-panel/95 px-2.5 text-xs font-medium text-ink shadow-float backdrop-blur transition-colors duration-150 ease-out hover:bg-well motion-reduce:transition-none"
        >
          Open Intelligence Map <ArrowRight aria-hidden className="size-3.5" />
        </Link>
      </div>
      <figcaption className="border-t border-hairline bg-panel px-4 py-3">
        <Legend hasCounties={hasCounties} />
        {styleNote ? <p className="mt-1.5 text-xs leading-4 text-steel">{styleNote}</p> : null}
      </figcaption>
    </figure>
  );
}
