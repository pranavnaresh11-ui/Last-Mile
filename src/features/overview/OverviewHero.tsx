"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import type { AlertDetail, ImpactResult, ImpactUnitsResponse } from "@/contracts";
import { DemoBadge } from "@/components/common/DemoBadge";
import { formatCount } from "@/components/common/EstimateText";
import { Skeleton } from "@/components/ui/skeleton";
import { buttonVariants } from "@/components/ui/button";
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

/**
 * The headline: how many people in the Hurricane Ida warning area the phone alert may not have reached
 * in a language they read well. Every figure comes from /api/impact; nothing here is typed in.
 */
export function OverviewHero({ alertId, alert, impact, impactPending, impactError, units, gaps }: OverviewHeroProps) {
  const [styleNote, setStyleNote] = useState<string | null>(null);
  const ready = impact && impact.level !== "none" ? impact : null;
  const headline = ready?.totals.lepOtherThanSpanish ?? null;
  const gapShare = ready ? percent(ready.templateGapShare) : null;
  const sent = alert ? etDateTime(alert.sent) : null;
  const incidentHref = routes.incident(alertId, { mode: "demo" });

  return (
    <section aria-labelledby="hero-h" className="grid overflow-hidden rounded-xl border border-hairline bg-panel lg:grid-cols-[minmax(0,1fr)_minmax(0,27rem)] xl:grid-cols-[minmax(0,1fr)_minmax(0,32rem)]">
      <div className="flex min-w-0 flex-col p-5 sm:p-6 lg:p-7">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <DemoBadge />
          <h2 id="hero-h" className="text-[0.8125rem] leading-5 font-medium text-ink">
            Hurricane Ida replay: who the warning may not have reached
          </h2>
        </div>
        <p className="mt-1 text-xs leading-5 text-steel">
          {alert ? (
            <>
              {alert.event}
              {alert.isEmergencyTag ? ", emergency tag" : ""}
              {sent ? (
                <>
                  {" · sent "}
                  <time className="mono text-[0.6875rem]" dateTime={alert.sent}>
                    {sent}
                  </time>
                </>
              ) : null}
              {" · "}
              {alert.senderName}
            </>
          ) : (
            "A real archived National Weather Service warning, shown as a historical replay."
          )}
        </p>

        <div className="mt-5 min-h-[7.5rem] sm:mt-6" aria-busy={impactPending}>
          {impactPending ? (
            <div role="status" aria-label="Loading the impact estimate" className="space-y-3">
              <Skeleton className="h-14 w-72 max-w-full" />
              <Skeleton className="h-4 w-64 max-w-full" />
              <Skeleton className="h-4 w-full max-w-lg" />
            </div>
          ) : headline && ready ? (
            <>
              <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span data-testid="headline-number" className="tabular text-[3.25rem] leading-none font-semibold tracking-[-0.04em] text-ink sm:text-[4.25rem]">
                  <span className="mr-1.5 font-normal text-steel" aria-hidden>
                    ≈
                  </span>
                  <span className="sr-only">about </span>
                  {formatCount(headline.estimate)}
                </span>
              </p>
              <p className="mt-3 max-w-[38rem] text-[0.9375rem] leading-6 text-ink">
                estimated people in the warning area who may not understand English or Spanish alerts
              </p>
            </>
          ) : (
            <div role="alert" className="max-w-lg space-y-1">
              <p className="text-[0.9375rem] font-medium text-ink">The replay estimate could not be loaded</p>
              <p className="text-[0.8125rem] leading-5 text-steel">{impactError ? describeError(impactError) : "The server returned no Census estimate for this area."}</p>
            </div>
          )}
        </div>

        {ready ? (
          <dl className="mt-5 grid gap-px overflow-hidden rounded-lg border border-hairline bg-hairline">
            <div className="bg-panel px-3.5 py-3">
              <dt className="text-xs leading-4 text-steel">No FCC template, even after June 2028</dt>
              <dd className="mt-1.5 flex flex-wrap items-baseline gap-x-2">
                {gapShare ? (
                  <>
                    <span data-testid="gap-share" className="tabular text-2xl leading-7 font-semibold tracking-[-0.02em] text-signal">
                      {gapShare}
                    </span>
                    <span className="text-xs text-steel">of them · ≈ {formatCount(ready.totals.lepNoFccTemplate.estimate)} people</span>
                  </>
                ) : (
                  <span className="text-[0.8125rem] text-steel">Not measured yet</span>
                )}
              </dd>
            </div>
          </dl>
        ) : null}

        <div className="mt-5 flex flex-wrap items-center gap-2">
          <Link href={incidentHref} className={cn(buttonVariants({ size: "lg" }), "px-3.5")}>
            Open the replay <ArrowRight aria-hidden />
          </Link>
        </div>

        {ready && headline ? (
          <details className="mt-4 text-xs leading-5 text-steel">
            <summary className="cursor-pointer font-medium hover:text-ink">How we estimated this</summary>
            <p className="mt-1.5">
              <span className="mono">
                Range {formatCount(headline.low)} to {formatCount(headline.high)}.
              </span>{" "}
              Counts people who speak English less than &ldquo;very well&rdquo; and speak a language other than Spanish; phone alerts are currently issued in English and Spanish.
              {gaps ? ` ${gaps.notCarried} languages and Census language groups are not carried by phone alerts.` : ""} Census estimates with 90% ranges, {ready.dataVintage}.
              {ready.level === "county" ? " Part of the area uses county-level estimates (lower precision)." : ""} Census data measures spoken English ability, not reading ability.
            </p>
          </details>
        ) : null}
      </div>

      <figure aria-label="Map of the Hurricane Ida warning area over Census tracts" className="relative flex min-h-[17rem] flex-col border-t border-hairline bg-canvas lg:min-h-0 lg:border-t-0 lg:border-l">
        <div className="relative min-h-[13rem] flex-1">
          {alert?.geometry ? (
            <OverviewMap polygon={alert.geometry} units={units?.units ?? null} className="absolute inset-0" onStyleNote={setStyleNote} />
          ) : (
            <div className="absolute inset-0 animate-pulse bg-well/40 motion-reduce:animate-none" />
          )}
          <Link
            href={routes.map({ incident: alertId, mode: "demo" })}
            className="absolute top-3 right-3 z-map inline-flex h-7 items-center gap-1.5 rounded-md border border-hairline bg-panel/95 px-2.5 text-xs font-medium text-ink shadow-float backdrop-blur transition-colors duration-fast hover:bg-well"
          >
            Open Intelligence Map <ArrowRight aria-hidden className="size-3.5" />
          </Link>
        </div>
        <figcaption className="border-t border-hairline bg-panel px-4 py-3">
          {styleNote ? <p className="mt-1.5 text-[0.6875rem] leading-4 text-steel">{styleNote}</p> : null}
        </figcaption>
      </figure>
    </section>
  );
}
