import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "cn";

export type MetricState = "ready" | "loading" | "not_measured" | "error";

export interface MetricTileProps {
  label: string;
  /** The measured value, already formatted. Estimates keep their "≈" and range. Never pass an invented number. */
  value?: React.ReactNode;
  /** Small unit or qualifier after the value, e.g. "people (estimate)". */
  unit?: React.ReactNode;
  /** One line under the value: range, source, freshness. */
  detail?: React.ReactNode;
  /** A badge next to the label: DemoBadge, StatusBadge. */
  badge?: React.ReactNode;
  /** Where the number leads. Every metric should open its detail. */
  href?: string;
  state?: MetricState;
  /** Shown when state is "not_measured". */
  emptyText?: string;
  tone?: "default" | "crimson" | "hazard" | "sage";
  className?: string;
}

const TONE = { default: "text-ink", crimson: "text-crimson", hazard: "text-hazard", sage: "text-sage" } as const;

/**
 * One number with its label, source line and destination. Lay several out with <MetricStrip>:
 * they share one bordered band divided by hairlines, not a row of separate cards.
 */
export function MetricTile({ label, value, unit, detail, badge, href, state = "ready", emptyText = "Not measured yet", tone = "default", className }: MetricTileProps) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="truncate text-xs text-steel">{label}</span>
          {badge}
        </span>
        {href ? <ArrowUpRight aria-hidden className="size-3.5 shrink-0 text-steel/60 transition-colors group-hover/metric:text-ink" /> : null}
      </div>
      <div className="mt-2 min-h-8">
        {state === "loading" ? (
          <Skeleton className="h-7 w-24" />
        ) : state === "not_measured" ? (
          <p className="pt-1 text-[0.8125rem] text-steel">{emptyText}</p>
        ) : state === "error" ? (
          <p className="pt-1 text-[0.8125rem] text-crimson">Could not load</p>
        ) : (
          <p className="flex flex-wrap items-baseline gap-x-1.5">
            <span className={cn("tabular text-2xl leading-8 font-semibold tracking-[-0.02em]", TONE[tone])}>{value}</span>
            {unit ? <span className="text-xs text-steel">{unit}</span> : null}
          </p>
        )}
      </div>
      {detail && state === "ready" ? <p className="tabular mt-1 text-xs leading-4 text-steel">{detail}</p> : null}
    </>
  );
  const base = cn("group/metric block min-w-0 bg-panel px-4 py-3.5", className);
  if (href) {
    return (
      <Link href={href} className={cn(base, "transition-colors hover:bg-well/60 focus-visible:z-10 focus-visible:outline-offset-[-2px]")} aria-busy={state === "loading"}>
        {body}
      </Link>
    );
  }
  return (
    <div className={base} aria-busy={state === "loading"}>
      {body}
    </div>
  );
}

/** A band of metric tiles separated by hairlines. Columns collapse on small screens. */
export function MetricStrip({ className, children, columns = 6 }: { className?: string; children: React.ReactNode; columns?: 2 | 3 | 4 | 5 | 6 }) {
  const cols = {
    2: "sm:grid-cols-2",
    3: "sm:grid-cols-3",
    4: "sm:grid-cols-2 lg:grid-cols-4",
    5: "sm:grid-cols-3 xl:grid-cols-5",
    6: "sm:grid-cols-3 xl:grid-cols-6",
  }[columns];
  return (
    <div data-slot="metric-strip" className={cn("grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-hairline bg-hairline", cols, className)}>
      {children}
    </div>
  );
}
