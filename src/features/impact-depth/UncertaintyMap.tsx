"use client";

import dynamic from "next/dynamic";
import { useId, useMemo, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { LimitationNote } from "@/components/common/LimitationNote";
import { formatCount } from "@/components/common/EstimateText";
import type { FeatureCollection, Geometry } from "@/contracts";
import { UNCERTAINTY_OVERLAY } from "./overlay";
import { reliabilityCounts, RELIABILITY_ORDER, RELIABILITY_STYLE, withUncertainty, type UnitUncertainty } from "./reliability";
import type { ImpactDepthResponse } from "./schema";

const AlertMap = dynamic(() => import("@/features/map/AlertMap"), {
  ssr: false,
  loading: () => <Skeleton className="h-[360px] w-full sm:h-[460px]" />,
});

type ColorBy = "share" | "uncertainty";

/**
 * The alert map with a "color by" switch: share of people with potential language-access needs (default) or how sure
 * the Census is about each tract's count (coefficient of variation from the published 90% margin of error).
 */
export function UncertaintyMap({
  polygon,
  units,
  depth,
  depthError,
}: {
  polygon: Geometry;
  units: FeatureCollection | null;
  depth: ImpactDepthResponse | undefined;
  depthError: boolean;
}) {
  const [colorBy, setColorBy] = useState<ColorBy>("share");
  const name = useId();
  const byGeoid = useMemo(() => new Map<string, UnitUncertainty>((depth?.units ?? []).map((u) => [u.geoid, u])), [depth]);
  const merged = useMemo<FeatureCollection | null>(
    () => (units && byGeoid.size > 0 ? { ...units, features: withUncertainty(units.features, byGeoid) } : units),
    [units, byGeoid],
  );
  const counts = useMemo(() => reliabilityCounts(depth?.units ?? []), [depth]);
  const ready = Boolean(depth && depth.units.length > 0);
  const showUncertainty = colorBy === "uncertainty" && ready;

  return (
    <div className="space-y-2">
      <fieldset className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <legend className="sr-only">Color Census tracts by</legend>
        <span className="text-muted-foreground" aria-hidden>Color tracts by:</span>
        <label className="inline-flex items-center gap-1.5">
          <input type="radio" name={name} value="share" checked={colorBy === "share"} onChange={() => setColorBy("share")} />
          Language-access share
        </label>
        <label className="inline-flex items-center gap-1.5">
          <input
            type="radio"
            name={name}
            value="uncertainty"
            checked={colorBy === "uncertainty"}
            disabled={!ready}
            onChange={() => setColorBy("uncertainty")}
          />
          How sure the Census is
        </label>
      </fieldset>
      <AlertMap polygon={polygon} units={merged} overlay={showUncertainty ? UNCERTAINTY_OVERLAY : null} />
      {depthError ? <LimitationNote>Margin-of-error data could not be loaded, so the uncertainty view is off.</LimitationNote> : null}
      {showUncertainty && depth ? (
        <div className="space-y-1 text-xs text-muted-foreground" data-testid="uncertainty-summary">
          <p>
            Of the {formatCount(depth.units.length)} Census {depth.level === "tract" ? "tracts" : "units"} in this warning,{" "}
            {RELIABILITY_ORDER.map((r, i) => (
              <span key={r}>
                {i > 0 ? (i === RELIABILITY_ORDER.length - 1 ? ", and " : ", ") : ""}
                <span className="tabular font-medium text-foreground">{formatCount(counts[r])}</span> {RELIABILITY_STYLE[r].short}
              </span>
            ))}
            .
          </p>
          <p>
            Each color describes the whole tract&apos;s estimate of people with potential language-access needs (speak English less than
            &quot;very well&quot;). CV (coefficient of variation) = margin of error ÷ 1.645 ÷ estimate; the ACS publishes 90% margins of
            error. The 12% and 40% cut points are a common rule of thumb, not a Census Bureau standard. Estimates under 100 people
            are marked unreliable whatever their CV. Split detailed-language figures have approximate margins and are not used here.
          </p>
        </div>
      ) : null}
    </div>
  );
}
