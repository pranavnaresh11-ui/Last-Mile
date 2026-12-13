import { EstimateText, formatCount } from "@/components/common/EstimateText";
import { LimitationNote } from "@/components/common/LimitationNote";
import { Skeleton } from "@/components/ui/skeleton";
import type { ImpactResult } from "@/contracts";
import { householdsView, percent, tableUsedLabel, type HouseholdsView } from "./labels";

export function ImpactPanel({ impact, countLabel }: { impact: ImpactResult | undefined; countLabel?: string }) {
  if (!impact) {
    return (
      <div className="space-y-3" aria-busy="true">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-6 w-3/4" />
        <Skeleton className="h-6 w-2/3" />
      </div>
    );
  }
  if (impact.level === "none") {
    return (
      <section aria-labelledby="impact-h" className="space-y-2 rounded-lg border border-border bg-card p-4">
        <h2 id="impact-h" className="text-base font-semibold">Who this warning may not reach</h2>
        <p className="text-sm text-muted-foreground">Impact estimate not available for this area yet.</p>
        {impact.warnings.map((w) => <LimitationNote key={w}>{w}</LimitationNote>)}
      </section>
    );
  }
  const t = impact.totals;
  const gap = percent(impact.templateGapShare);
  const hh = householdsView(impact);
  return (
    <section aria-labelledby="impact-h" className="space-y-4 rounded-lg border border-border bg-card p-4">
      <h2 id="impact-h" className="text-base font-semibold">Who this warning may not reach</h2>
      <p className="text-lg leading-snug">
        <span className="tabular text-3xl font-semibold">≈ {formatCount(t.lepOtherThanSpanish.estimate)}</span>{" "}
        people{" "}
        <span className="tabular text-muted-foreground">
          (range {formatCount(t.lepOtherThanSpanish.low)} to {formatCount(t.lepOtherThanSpanish.high)})
        </span>{" "}
        with potential language-access needs speak a language other than English or Spanish.
      </p>
      <p className="text-sm">
        <EstimateText value={t.lepSpanish} /> speak Spanish (phone alerts are currently issued in English and Spanish).
      </p>
      {gap ? (
        <p className="text-sm">
          <span className="font-semibold text-lm-warning">{gap}</span> of them (
          <EstimateText value={t.lepNoFccTemplate} />) speak a language with no FCC template, even after 2028.
        </p>
      ) : null}
      <Households view={hh} />
      <dl className="grid grid-cols-1 gap-x-4 gap-y-1 text-xs text-muted-foreground sm:grid-cols-[auto_1fr]">
        <dt className="font-medium text-foreground">Census tracts</dt>
        <dd className="tabular">{countLabel ?? `${formatCount(impact.unitsIntersected)} intersect the warning`}</dd>
        <dt className="font-medium text-foreground">Method</dt>
        <dd>{tableUsedLabel(impact.tableUsed)}</dd>
        <dt className="font-medium text-foreground">Data</dt>
        <dd>{impact.dataVintage}</dd>
      </dl>
      <LimitationNote>{impact.disclaimer}</LimitationNote>
      {impact.warnings
        .filter((w) => hh.kind !== "unavailable" || w !== hh.warning)
        .map((w) => <LimitationNote key={w}>{w}</LimitationNote>)}
    </section>
  );
}

/** One household total for the whole area (A-015), never split by language. */
function Households({ view: v }: { view: HouseholdsView }) {
  if (v.kind === "unavailable") {
    return (
      <p className="text-sm text-muted-foreground" data-testid="households">
        Limited-English households: not available for this area.
        {v.warning ? <span className="block text-xs">{v.warning}</span> : null}
      </p>
    );
  }
  return (
    <p className="text-sm" data-testid="households">
      <span className="tabular">{v.limited}</span> limited-English households, of{" "}
      <span className="tabular">{v.total}</span> households in this area (all languages together).
      <span className="block text-xs text-muted-foreground">{v.note}</span>
    </p>
  );
}
