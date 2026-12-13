import { estimateLabel, EstimateText, formatCount } from "@/components/common/EstimateText";
import { LimitationNote } from "@/components/common/LimitationNote";
import { Skeleton } from "@/components/ui/skeleton";
import type { ImpactResult } from "@/contracts";
import { percent, tableUsedLabel } from "./labels";

export function ImpactPanel({ impact }: { impact: ImpactResult | undefined }) {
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
      {impact.households ? (
        <p className="text-sm">
          {estimateLabel(impact.households.limitedEnglishHouseholds)} households where no one 14 or older speaks English very well.
          <span className="block text-xs text-muted-foreground">{impact.households.note}</span>
        </p>
      ) : null}
      <dl className="grid grid-cols-1 gap-x-4 gap-y-1 text-xs text-muted-foreground sm:grid-cols-[auto_1fr]">
        <dt className="font-medium text-foreground">Census tracts</dt>
        <dd className="tabular">{formatCount(impact.unitsIntersected)} intersect the warning ({impact.level} level)</dd>
        <dt className="font-medium text-foreground">Method</dt>
        <dd>{tableUsedLabel(impact.tableUsed)}</dd>
        <dt className="font-medium text-foreground">Data</dt>
        <dd>{impact.dataVintage}</dd>
      </dl>
      <LimitationNote>{impact.disclaimer}</LimitationNote>
      {impact.warnings.map((w) => <LimitationNote key={w}>{w}</LimitationNote>)}
    </section>
  );
}
