"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { History, RefreshCw, WifiOff } from "lucide-react";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { Skeleton } from "@/components/ui/skeleton";
import { useAlerts } from "@/hooks/api";
import { routes } from "@/lib/routes";
import { useDataModeStore } from "@/stores/dataMode";
import { cn } from "cn";
import { useOverlapCounts } from "@/features/overlap/useOverlaps";
import { AlertCard } from "./AlertCard";
import { DEFAULT_FILTERS, DEMO_ALERT_ID, SEVERITY_ORDER, absoluteTime, filterAlerts, relativeTime, type AlertFilters } from "./filter";

function DemoCard({ overlaps }: { overlaps?: number }) {
  return (
    <Link
      href={routes.incident(DEMO_ALERT_ID, { mode: "demo" })}
      className="block rounded-lg border-2 border-lm-demo/60 bg-lm-demo/10 p-4 hover:bg-lm-demo/15 focus-visible:border-lm-demo"
    >
      <span className="inline-flex h-5 items-center rounded border border-lm-demo/60 px-1.5 text-xs font-semibold tracking-wide text-lm-demo">
        DEMO DATA
      </span>
      <h2 className="mt-2 text-lg font-semibold">Hurricane Ida replay: NYC Flash Flood Emergency, Sept 1, 2021.</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        A real archived National Weather Service warning, shown as a historical replay. Open it to see who it may not have reached and
        how a translation is checked.
      </p>
      {overlaps ? (
        <p className="mt-1 text-sm text-lm-warning">
          Overlaps with {overlaps} other archived warning{overlaps === 1 ? "" : "s"} from the same night.
        </p>
      ) : null}
    </Link>
  );
}

function ModeSwitch({ mode }: { mode: "live" | "demo" }) {
  return (
    <div role="group" aria-label="Data source" className="inline-flex rounded-md border border-border p-0.5">
      {(["live", "demo"] as const).map((m) => (
        <Link
          key={m}
          href={routes.incidents({ mode: m })}
          aria-current={m === mode ? "true" : undefined}
          className={cn(
            "rounded px-3 py-1 text-sm",
            m === mode ? "bg-muted font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {m === "live" ? "Live alerts" : "Sample data"}
        </Link>
      ))}
    </div>
  );
}

export function AlertsView({ mode }: { mode: "live" | "demo" }) {
  const query = useAlerts(mode);
  const overlapCounts = useOverlapCounts(mode).data?.counts;
  const setMode = useDataModeStore((s) => s.setMode);
  const [filters, setFilters] = useState<AlertFilters>(DEFAULT_FILTERS);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (query.data) setMode(query.data.dataMode, query.data.fetchedAt);
  }, [query.data, setMode]);

  const visible = useMemo(() => (query.data ? filterAlerts(query.data.alerts, filters) : []), [query.data, filters]);
  const data = query.data;
  const isStale = data ? data.stale || data.dataMode === "stale" : false;
  const isOffline = data?.dataMode === "offline";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Alerts</h1>
          <p className="text-sm text-muted-foreground">
            {mode === "live"
              ? "Active alerts from the National Weather Service (api.weather.gov)."
              : "Sample alerts for building and testing the app. Not current alerts."}
          </p>
        </div>
        <ModeSwitch mode={mode} />
      </div>

      <DemoCard overlaps={overlapCounts?.[DEMO_ALERT_ID]?.confirmed} />

      {isOffline ? (
        <div role="status" className="flex gap-3 rounded-lg border border-lm-neutral/60 bg-lm-neutral/10 px-4 py-3">
          <WifiOff aria-hidden className="mt-0.5 size-5 shrink-0" />
          <p className="text-sm">
            <span className="font-semibold">OFFLINE.</span> We could not reach the National Weather Service and have no saved copy.{" "}
            <Link href={routes.incident(DEMO_ALERT_ID, { mode: "demo" })} className="text-lm-accent underline">
              Open the Hurricane Ida replay
            </Link>{" "}
            instead.
          </p>
        </div>
      ) : null}
      {isStale && data ? (
        <div role="status" className="flex gap-3 rounded-lg border border-lm-stale/60 bg-lm-stale/10 px-4 py-3">
          <History aria-hidden className="mt-0.5 size-5 shrink-0 text-lm-stale" />
          <p className="text-sm">
            <span className="font-semibold">STALE DATA.</span> The National Weather Service did not respond. This is the last copy we
            received, {relativeTime(data.fetchedAt, now)} ({absoluteTime(data.fetchedAt)}). It may be out of date.
          </p>
        </div>
      ) : null}

      <fieldset className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-lg border border-border px-4 py-3">
        <legend className="px-1 text-sm font-medium">Filters</legend>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-4 accent-[var(--lm-accent)]"
            checked={filters.weaOnly}
            onChange={(e) => setFilters((f) => ({ ...f, weaOnly: e.target.checked }))}
          />
          Phone-alert types only
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-4 accent-[var(--lm-accent)]"
            checked={filters.hasImpact}
            onChange={(e) => setFilters((f) => ({ ...f, hasImpact: e.target.checked }))}
          />
          Has impact estimate
        </label>
        <label className="flex items-center gap-2 text-sm">
          Severity
          <select
            className="rounded-md border border-border bg-card px-2 py-1 text-sm"
            value={filters.minSeverity}
            onChange={(e) => setFilters((f) => ({ ...f, minSeverity: e.target.value as AlertFilters["minSeverity"] }))}
          >
            <option value="any">Any</option>
            {SEVERITY_ORDER.slice(0, 4).map((s) => (
              <option key={s} value={s}>
                {s === "Extreme" ? "Extreme only" : `${s} or worse`}
              </option>
            ))}
          </select>
        </label>
        {data ? (
          <p className="ml-auto flex items-center gap-1.5 text-xs text-muted-foreground">
            <RefreshCw aria-hidden className="size-3" />
            Last updated {absoluteTime(data.fetchedAt)}
            {mode === "live" ? " · refreshes every minute" : ""}
          </p>
        ) : null}
      </fieldset>

      <section aria-labelledby="alerts-heading" aria-busy={query.isPending}>
        <h2 id="alerts-heading" className="sr-only">
          Alert list
        </h2>
        {query.isPending ? (
          <div className="grid gap-3 md:grid-cols-2">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-32 rounded-lg" />
            ))}
          </div>
        ) : query.isError ? (
          <ErrorState
            error={query.error}
            title="Could not load alerts"
            action={
              <button type="button" className="text-sm text-lm-accent underline" onClick={() => query.refetch()}>
                Try again
              </button>
            }
          />
        ) : visible.length === 0 ? (
          <EmptyState title="No active alerts of these types right now.">
            Open the Ida replay or turn off the filter.
          </EmptyState>
        ) : (
          <>
            <p className="mb-3 text-sm text-muted-foreground" aria-live="polite">
              Showing {visible.length} of {data?.alerts.filter((a) => a.id !== DEMO_ALERT_ID).length ?? 0} alerts.
            </p>
            <ul className="grid gap-3 md:grid-cols-2">
              {visible.map((a) => (
                <AlertCard key={a.id} alert={a} mode={mode} now={now} overlaps={overlapCounts?.[a.id]} />
              ))}
            </ul>
          </>
        )}
        {data && data.warnings.length > 0 ? (
          <ul className="mt-4 space-y-1 text-xs text-muted-foreground">
            {data.warnings.map((w) => (
              <li key={w}>Note: {w}</li>
            ))}
          </ul>
        ) : null}
      </section>
    </div>
  );
}
