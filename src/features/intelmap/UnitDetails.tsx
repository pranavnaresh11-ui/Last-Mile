"use client";

import { useMemo } from "react";
import { MousePointerClick, X } from "lucide-react";
import type { FeatureCollection } from "@/contracts";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { estimateLabel, formatCount } from "@/components/common/EstimateText";
import { LoadingLines } from "@/components/common/LoadingRows";
import { DetailList, DetailRow } from "@/components/common/Panel";
import { StatusBadge } from "@/components/common/StatusBadge";
import { useImpact } from "@/hooks/api";
import { geoidParts, sharePercent, topUnits, unitProps, type UnitProps } from "./logic";

type UnitFeature = FeatureCollection["features"][number];

/** The five units with the most estimated people allocated to the warning: a place to start. */
function TopUnits({ units, onSelect }: { units: FeatureCollection | null; onSelect: (geoid: string) => void }) {
  const top = useMemo(() => topUnits(units, 5), [units]);
  if (top.length === 0) return null;
  return (
    <section aria-labelledby="top-units-h" className="space-y-2">
      <h3 id="top-units-h" className="eyebrow">
        Largest communication gaps
      </h3>
      <ol className="divide-y divide-hairline rounded-lg border border-hairline">
        {top.map((u, i) => (
          <li key={u.geoid}>
            <button type="button" onClick={() => onSelect(u.geoid)} className="flex w-full items-center gap-3 px-3 py-2 text-left outline-offset-[-2px] hover:bg-well/60">
              <span className="mono w-4 shrink-0 text-xs text-steel">{i + 1}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[0.8125rem] text-ink">{u.name}</span>
                <span className="mono block text-[0.6875rem] text-steel">GEOID {u.geoid}</span>
              </span>
              <span className="mono shrink-0 text-right text-xs text-ink">
                {u.lepOtherThanSpanish < 100 ? "under 100" : `≈ ${formatCount(u.lepOtherThanSpanish)}`}
                <span className="block text-[0.6875rem] text-steel">{sharePercent(u.lepShare)} share</span>
              </span>
            </button>
          </li>
        ))}
      </ol>
      <p className="text-xs leading-4 text-steel">Estimated people who speak a language other than English or Spanish and have potential language-access needs, allocated to the warning by area.</p>
    </section>
  );
}

/**
 * One Census unit's real numbers. The first block comes from the unit feed (/api/impact/units). The second
 * block is the same impact method run on the unit's own outline (/api/impact with its geometry), so it has
 * estimates with margins of error and the unit's languages.
 */
function SelectedUnit({ unit, feature, mode, onClear }: { unit: UnitProps; feature: UnitFeature; mode: "live" | "demo"; onClear: () => void }) {
  const req = useMemo(() => ({ geometry: feature.geometry, mode }), [feature, mode]);
  const q = useImpact(req);
  const parts = geoidParts(unit.geoid);
  const d = q.data;
  return (
    <section aria-labelledby="unit-h" className="space-y-4" data-testid="unit-details">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow">{unit.isCounty ? "Selected county" : "Selected Census tract"}</p>
          <h3 id="unit-h" className="text-[0.9375rem] leading-6 font-semibold text-ink">
            {unit.name}
          </h3>
          <p className="mono text-[0.6875rem] text-steel">
            GEOID {unit.geoid} · state {parts.state} · county {parts.county}
            {parts.tract ? ` · tract ${parts.tract}` : ""}
          </p>
        </div>
        <button type="button" onClick={onClear} aria-label="Clear selection" className="flex size-7 shrink-0 items-center justify-center rounded-md text-steel hover:bg-well hover:text-ink">
          <X aria-hidden className="size-4" />
        </button>
      </div>
      {unit.isCounty ? (
        <StatusBadge status="warn">County estimate (lower precision)</StatusBadge>
      ) : null}

      <div>
        <h4 className="eyebrow mb-1">Inside this warning</h4>
        <DetailList>
          <DetailRow label="Area inside the warning" mono>
            {unit.fraction < 0.01 ? "under 1%" : `${Math.round(unit.fraction * 100)}%`}
          </DetailRow>
          <DetailRow label="Share with potential language-access needs" mono>
            {sharePercent(unit.lepShare)}
          </DetailRow>
          <DetailRow label="Other than English or Spanish, allocated to the warning" mono>
            {unit.lepOtherThanSpanish < 100 ? "under 100 (estimate)" : `≈ ${formatCount(unit.lepOtherThanSpanish)} (estimate)`}
          </DetailRow>
        </DetailList>
      </div>

      <div>
        <h4 className="eyebrow mb-1">{unit.isCounty ? "Whole county" : "Whole tract"}: who lives here</h4>
        {q.isPending ? (
          <LoadingLines lines={4} className="py-2" />
        ) : q.isError ? (
          <ErrorState error={q.error} title="This unit's estimates could not be loaded" />
        ) : d && d.level !== "none" ? (
          <>
            <DetailList>
              <DetailRow label="People 5 and older" mono>
                {estimateLabel(d.totals.population5plus)}
              </DetailRow>
              <DetailRow label={'Speak English less than "very well"'} mono>
                {estimateLabel(d.totals.lepAll)}
              </DetailRow>
              <DetailRow label="Of those, Spanish" mono>
                {estimateLabel(d.totals.lepSpanish)}
              </DetailRow>
              <DetailRow label="Of those, other than Spanish" mono>
                {estimateLabel(d.totals.lepOtherThanSpanish)}
              </DetailRow>
              {d.households ? (
                <DetailRow label="Limited-English households" mono>
                  {estimateLabel(d.households.limitedEnglishHouseholds)}
                </DetailRow>
              ) : null}
            </DetailList>
            {d.languages.length > 0 ? (
              <div className="mt-3">
                <h4 className="eyebrow mb-1">Languages here (top {Math.min(6, d.languages.length)})</h4>
                <ol className="divide-y divide-hairline text-[0.8125rem]">
                  {d.languages.slice(0, 6).map((l) => (
                    <li key={l.code} className="flex items-baseline justify-between gap-4 py-1.5">
                      <span className="min-w-0 text-ink">{l.name}</span>
                      <span className="mono shrink-0 text-right text-xs text-steel">{estimateLabel(l.estimate)}</span>
                    </li>
                  ))}
                </ol>
              </div>
            ) : null}
            <p className="mt-3 text-xs leading-4 text-steel">
              {d.dataVintage}. Estimates with 90% ranges, computed by the same method as the warning estimate on this unit&apos;s outline
              {d.unitsIntersected > 1 ? ` (${d.unitsIntersected} units touch the outline; neighbours add slivers)` : ""}. Small areas have wide ranges.
            </p>
          </>
        ) : (
          <p className="py-2 text-[0.8125rem] text-steel">No Census estimate is available for this unit.</p>
        )}
      </div>
    </section>
  );
}

export function UnitDetails({
  units,
  unitsLoading,
  unitsError,
  selectedId,
  mode,
  onSelect,
}: {
  units: FeatureCollection | null;
  unitsLoading: boolean;
  unitsError: unknown;
  selectedId: string | null;
  mode: "live" | "demo";
  onSelect: (geoid: string | null) => void;
}) {
  const feature = useMemo(() => (selectedId ? (units?.features.find((f) => String(f.properties.geoid) === selectedId) ?? null) : null), [units, selectedId]);
  if (unitsError) return <ErrorState error={unitsError} title="Census units could not be loaded for the map" />;
  if (unitsLoading) return <LoadingLines lines={5} />;
  if (!units || units.features.length === 0) {
    return (
      <EmptyState compact title="No Census units for this area">
        The warning polygon does not intersect any loaded Census tract or county.
      </EmptyState>
    );
  }
  return (
    <div className="space-y-5">
      {feature ? (
        <SelectedUnit unit={unitProps(feature)} feature={feature} mode={mode} onClear={() => onSelect(null)} />
      ) : (
        <EmptyState compact icon={MousePointerClick} title="Select a Census tract">
          Click a tract on the map, or pick one below, to see who lives there.
        </EmptyState>
      )}
      <TopUnits units={units} onSelect={onSelect} />
    </div>
  );
}
