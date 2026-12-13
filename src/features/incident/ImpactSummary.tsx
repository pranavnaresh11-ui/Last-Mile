import { EstimateText, formatCount } from "@/components/common/EstimateText";
import { ErrorState } from "@/components/common/ErrorState";
import { Panel } from "@/components/common/Panel";
import { Skeleton } from "@/components/ui/skeleton";
import type { ImpactResult } from "@/contracts";
import { householdsView, percent, tableUsedLabel } from "@/features/alert/labels";
import { Info } from "lucide-react";
import type { IncidentData } from "./useIncidentData";

const HEADING = "Who this warning may not reach";

/**
 * The headline: how many people with potential language-access needs live in the warning area and speak a
 * language phone alerts do not carry. Every figure is the server's Census estimate with its 90% range.
 */
export function ImpactSummary({ data }: { data: Pick<IncidentData, "impact" | "impactState" | "impactError"> }) {
  if (data.impactState === "none") {
    return (
      <Panel aria-labelledby="impact-h" className="p-4">
        <h2 id="impact-h" className="eyebrow">{HEADING}</h2>
        <p className="mt-2 text-[0.8125rem] text-steel">Impact estimate not available for this area yet. This warning has no map area that intersects the loaded Census data.</p>
      </Panel>
    );
  }
  if (data.impactState === "error") return <ErrorState error={data.impactError} title="The impact estimate could not be loaded" />;
  const impact = data.impact;
  if (!impact) {
    return (
      <Panel aria-labelledby="impact-h" aria-busy="true" className="space-y-3 p-4">
        <h2 id="impact-h" className="eyebrow">{HEADING}</h2>
        <Skeleton className="h-10 w-56" />
        <Skeleton className="h-4 w-4/5" />
        <Skeleton className="h-3 w-full" />
      </Panel>
    );
  }
  if (impact.level === "none") {
    return (
      <Panel aria-labelledby="impact-h" className="space-y-2 p-4">
        <h2 id="impact-h" className="eyebrow">{HEADING}</h2>
        <p className="text-[0.8125rem] text-steel">Impact estimate not available for this area yet.</p>
        {impact.warnings.map((w) => <Caveat key={w}>{w}</Caveat>)}
      </Panel>
    );
  }

  const t = impact.totals;
  const gap = percent(impact.templateGapShare);
  const hh = householdsView(impact);
  return (
    <Panel aria-labelledby="impact-h">
      <div className="px-4 pt-4 pb-4 sm:px-5 sm:pt-5">
        <h2 id="impact-h" className="eyebrow">{HEADING}</h2>
        <p className="mt-2.5 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
          <span className="tabular text-[2.5rem] leading-none font-semibold tracking-[-0.03em] text-ink sm:text-[2.75rem]">≈ {formatCount(t.lepOtherThanSpanish.estimate)}</span>
          <span className="text-sm text-ink">people</span>
          <span className="mono text-xs text-steel">
            (range {formatCount(t.lepOtherThanSpanish.low)} to {formatCount(t.lepOtherThanSpanish.high)})
          </span>
        </p>
        <p className="mt-2 max-w-[44rem] text-[0.9375rem] leading-6 text-ink">
          with potential language-access needs speak a language other than English or Spanish.
        </p>
        <GapBar impact={impact} />
      </div>

      <dl className="grid grid-cols-1 border-t border-hairline sm:grid-cols-3 sm:divide-x sm:divide-hairline">
        <Fact label="No FCC template">
          {gap ? (
            <>
              <span className="tabular text-xl leading-7 font-semibold text-signal">{gap}</span>
              <span className="mt-0.5 block text-xs leading-[1.125rem] text-steel">
                of them (<EstimateText value={t.lepNoFccTemplate} />) speak a language with no FCC template, even after 2028.
              </span>
            </>
          ) : (
            <span className="text-[0.8125rem] text-steel">Not available for this area.</span>
          )}
        </Fact>
        <Fact label="Spanish">
          <span className="tabular text-xl leading-7 font-semibold text-ink">≈ {formatCount(t.lepSpanish.estimate)}</span>
          <span className="mt-0.5 block text-xs leading-[1.125rem] text-steel">
            <EstimateText value={t.lepSpanish} /> speak Spanish (phone alerts are currently issued in English and Spanish).
          </span>
        </Fact>
        <Fact label="Limited-English households">
          <div data-testid="households">
            {hh.kind === "unavailable" ? (
              <span className="text-[0.8125rem] text-steel">
                Limited-English households: not available for this area.
                {hh.warning ? <span className="mt-0.5 block text-xs">{hh.warning}</span> : null}
              </span>
            ) : (
              <>
                <span className="tabular text-xl leading-7 font-semibold text-ink">{hh.limited.split(" (")[0]}</span>
                <span className="mt-0.5 block text-xs leading-[1.125rem] text-steel">
                  <span className="tabular">{hh.limited}</span> limited-English households, of <span className="tabular">{hh.total}</span> households in this area (all languages together).
                  <span className="mt-1 block">{hh.note}</span>
                </span>
              </>
            )}
          </div>
        </Fact>
      </dl>

      <div className="space-y-2 border-t border-hairline px-4 py-3 text-xs leading-[1.125rem] text-steel sm:px-5">
        <p>
          <span className="tabular text-ink">{formatCount(impact.unitsIntersected)}</span> Census areas intersect the warning ({impact.level} level). {tableUsedLabel(impact.tableUsed)}{" "}
          <span className="mono text-[0.6875rem]">{impact.dataVintage}</span>
        </p>
        <Caveat>{impact.disclaimer}</Caveat>
        {impact.warnings.filter((w) => hh.kind !== "unavailable" || w !== hh.warning).length > 0 ? (
          <details className="group/caveats">
            <summary className="cursor-pointer list-none text-steel hover:text-ink [&::-webkit-details-marker]:hidden">
              <span className="underline decoration-hairline underline-offset-2">How precise is this estimate? ({impact.warnings.length} notes)</span>
            </summary>
            <ul className="mt-2 space-y-1.5">
              {impact.warnings
                .filter((w) => hh.kind !== "unavailable" || w !== hh.warning)
                .map((w) => (
                  <li key={w}>
                    <Caveat>{w}</Caveat>
                  </li>
                ))}
            </ul>
          </details>
        ) : null}
      </div>
    </Panel>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="border-b border-hairline px-4 py-3 last:border-b-0 sm:border-b-0 sm:px-5">
      <dt className="text-xs text-steel">{label}</dt>
      <dd className="mt-1">{children}</dd>
    </div>
  );
}

function Caveat({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex gap-1.5">
      <Info aria-hidden className="mt-0.5 size-3.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

/**
 * Everyone in the area with potential language-access needs, split three ways. One orange hue plus a neutral;
 * each part is named and numbered in the legend, so the bar never relies on color.
 */
function GapBar({ impact }: { impact: ImpactResult }) {
  const t = impact.totals;
  const spanish = t.lepSpanish.estimate;
  const none = t.lepNoFccTemplate.estimate;
  const later = Math.max(0, t.lepOtherThanSpanish.estimate - none);
  const total = spanish + none + later;
  if (total <= 0) return null;
  const parts = [
    { key: "none", label: "No FCC template, even after 2028", value: none, swatch: "bg-signal", derived: false },
    { key: "later", label: "FCC template planned for June 2028", value: later, swatch: "bg-signal/40", derived: true },
    { key: "es", label: "Spanish: carried by phone alerts today", value: spanish, swatch: "bg-steel/35", derived: false },
  ];
  return (
    <figure className="mt-4" aria-label="People with potential language-access needs in the warning area, by phone-alert coverage">
      <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full" aria-hidden>
        {parts.map((p) => (
          <span key={p.key} className={`${p.swatch} first:rounded-l-full last:rounded-r-full`} style={{ width: `${(p.value / total) * 100}%` }} />
        ))}
      </div>
      <figcaption>
        <ul className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1 text-xs text-steel">
          {parts.map((p) => (
            <li key={p.key} className="flex items-center gap-1.5">
              <span aria-hidden className={`size-2 rounded-[2px] ${p.swatch}`} />
              <span>{p.label}</span>
              <span className="mono text-[0.6875rem] text-ink" title={p.derived ? "Other-than-Spanish estimate minus the no-template estimate" : undefined}>
                ≈ {formatCount(p.value)}
              </span>
            </li>
          ))}
        </ul>
      </figcaption>
    </figure>
  );
}
