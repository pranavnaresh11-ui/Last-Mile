import { EstimateText } from "@/components/common/EstimateText";
import { LimitationNote } from "@/components/common/LimitationNote";
import { Skeleton } from "@/components/ui/skeleton";
import { percent } from "@/features/alert/labels";
import type { ImpactDepthResponse } from "./schema";

/**
 * Area-weighted counts of older people and people with a disability in the warning area.
 * Everyone in the area, all languages together: tract tables do not cross these with language.
 */
export function AgeDisabilityPanel({ depth, error }: { depth: ImpactDepthResponse | undefined; error: boolean }) {
  return (
    <section aria-labelledby="age-dis-h" className="space-y-3 rounded-lg border border-border bg-card p-4" data-testid="age-disability">
      <h2 id="age-dis-h" className="text-base font-semibold">Age and disability in this area</h2>
      {error ? (
        <p className="text-sm text-muted-foreground">Not available yet: the age and disability figures could not be loaded.</p>
      ) : !depth ? (
        <div className="space-y-2" aria-busy="true">
          <Skeleton className="h-5 w-3/4" />
          <Skeleton className="h-5 w-2/3" />
        </div>
      ) : !depth.ageDisability.available ? (
        <p className="text-sm text-muted-foreground">Not available yet for this area. {depth.ageDisability.reason}</p>
      ) : (
        <>
          <ul className="space-y-1.5 text-sm">
            <li>
              <EstimateText value={depth.ageDisability.totals.age65} /> people aged 65 or older, of{" "}
              <EstimateText value={depth.ageDisability.totals.population} /> people in total.
            </li>
            <li>
              <EstimateText value={depth.ageDisability.totals.disability} /> people with a disability, of{" "}
              <EstimateText value={depth.ageDisability.totals.civilianNoninstitutionalized} /> not living in institutions.
            </li>
            <li>
              <EstimateText value={depth.ageDisability.totals.disability65} /> people aged 65 or older with a disability.
            </li>
          </ul>
          {depth.ageDisability.unitsMissing > 0 ? (
            <LimitationNote>
              New York part only: these totals cover {percent(depth.ageDisability.coverageShare) ?? "part"} of the people (age 5+)
              estimated in this warning area. {depth.ageDisability.unitsMissing} Census{" "}
              {depth.ageDisability.unitsMissing === 1 ? "unit" : "units"} outside New York State tracts {depth.ageDisability.unitsMissing === 1 ? "is" : "are"} not included,
              because age and disability data is loaded only for New York.
            </LimitationNote>
          ) : null}
          <LimitationNote>
            Estimates with 90% margins of error, {depth.ageDisabilitySource?.dataVintage ?? "ACS"} (tables B01001 and B18101), from{" "}
            {depth.ageDisability.unitsUsed} Census tracts, assuming people are spread evenly across each tract. These counts cover
            everyone in the area, in every language; they are not combined with the language figures because the Census does
            not publish that cross-tabulation for tracts. Disability counts exclude people living in institutions such as nursing
            homes.
          </LimitationNote>
        </>
      )}
    </section>
  );
}
