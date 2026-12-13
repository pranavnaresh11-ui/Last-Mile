"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Map as MapIcon } from "lucide-react";
import type { AlertDetail, ImpactResult, ImpactUnitsResponse } from "@/contracts";
import { DemoBadge } from "@/components/common/DemoBadge";
import { formatCount } from "@/components/common/EstimateText";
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
        <span className="mono text-[0.6875rem]">{items[0]?.label}</span>
        <span className="flex h-2 w-28 overflow-hidden rounded-sm" aria-hidden>
          {LEP_SHARE_COLORS.map((c) => (
            <span key={c} className="flex-1" style={{ background: c }} />
          ))}
        </span>
        <span className="mono text-[0.6875rem]">{items[items.length - 1]?.label}</span>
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
export function OverviewHero({ alertId, alert, impact, impactPending, impactError, units, gaps }: OverviewHeroProps) {
  const [styleNote, setStyleNote] = useState<string | null>(null);
  const ready = impact && impact.level !== "none" ? impact : null;
  const headline = ready?.totals.lepOtherThanSpanish ?? null;
  const gapShare = ready ? percent(ready.templateGapShare) : null;
  const hasCounties = Boolean(units?.units.features.some((f) => String(f.properties.geoid ?? "").length <= 5));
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
            <div role="status" className="max-w-lg space-y-1">
              <p className="text-[0.9375rem] font-medium text-ink">Calculating the Census estimate for the warning area</p>
              <p className="text-[0.8125rem] leading-5 text-steel">
                {alert?.areaDesc ? `Warning area: ${alert.areaDesc}. ` : ""}
                The server is overlaying the warning polygon on Census tracts; the first run can take several seconds.
              </p>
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
                <span className="mono text-xs text-steel">
                  range {formatCount(headline.low)} to {formatCount(headline.high)}
                </span>
              </p>
              <p className="mt-3 max-w-[38rem] text-[0.9375rem] leading-6 text-ink">
                estimated people in the warning area with potential language-access needs (speak English less than &ldquo;very well&rdquo;) who speak a
                language other than Spanish. <span className="text-steel">Phone alerts are currently issued in English and Spanish.</span>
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
          <dl className="mt-5 grid gap-px overflow-hidden rounded-lg border border-hairline bg-hairline sm:grid-cols-2">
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
            <div className="bg-panel px-3.5 py-3">
              <dt className="text-xs leading-4 text-steel">Languages and Census language groups phone alerts do not carry</dt>
              <dd className="mt-1.5 flex flex-wrap items-baseline gap-x-2">
                <span className="tabular text-2xl leading-7 font-semibold tracking-[-0.02em] text-ink">{gaps ? gaps.notCarried : "–"}</span>
                {gaps ? <span className="text-xs text-steel">{gaps.noTemplate} with no FCC template</span> : null}
              </dd>
            </div>
          </dl>
        ) : null}

        <div className="mt-5 flex flex-wrap items-center gap-2">
          <Link href={incidentHref} className={cn(buttonVariants({ size: "lg" }), "px-3.5")}>
            Open the replay <ArrowRight aria-hidden />
          </Link>
          <Link href={routes.map({ incident: alertId, mode: "demo" })} className={cn(buttonVariants({ variant: "outline", size: "lg" }), "px-3.5")}>
            <MapIcon aria-hidden /> Explore the map
          </Link>
        </div>

        {ready ? (
          <p className="mt-4 text-xs leading-5 text-steel">
            Census estimates with 90% ranges, {ready.dataVintage}.{ready.level === "county" ? " Part of the area uses county-level estimates (lower precision)." : ""} Census data
            measures spoken English ability, not reading ability.
          </p>
        ) : null}
      </div>

      <figure aria-label="Map of the Hurricane Ida warning area over Census tracts" className="relative flex min-h-[17rem] flex-col border-t border-hairline bg-canvas lg:min-h-0 lg:border-t-0 lg:border-l">
        <div className="relative min-h-[13rem] flex-1">
          {alert?.geometry ? (
            <OverviewMap polygon={alert.geometry} units={units?.units ?? null} className="absolute inset-0" onStyleNote={setStyleNote} />
          ) : (
            <div className="absolute inset-0 grid place-items-center bg-well/40 px-4 text-center text-xs text-steel">Loading the warning outline</div>
          )}
          <Link
            href={routes.map({ incident: alertId, mode: "demo" })}
            className="absolute top-3 right-3 z-map inline-flex h-7 items-center gap-1.5 rounded-md border border-hairline bg-panel/95 px-2.5 text-xs font-medium text-ink shadow-float backdrop-blur transition-colors duration-fast hover:bg-well"
          >
            Open Intelligence Map <ArrowRight aria-hidden className="size-3.5" />
          </Link>
        </div>
        <figcaption className="border-t border-hairline bg-panel px-4 py-3">
          <Legend hasCounties={hasCounties} />
          {styleNote ? <p className="mt-1.5 text-[0.6875rem] leading-4 text-steel">{styleNote}</p> : null}
        </figcaption>
      </figure>
    </section>
  );
}
