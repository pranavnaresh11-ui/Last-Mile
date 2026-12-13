"use client";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { DataMode } from "@/contracts";
import { useDataModeStore } from "@/stores/dataMode";
import { cn } from "cn";

const MODE_INFO: Record<DataMode, { label: string; className: string; tip: string }> = {
  live: {
    label: "LIVE DATA",
    className: "border-lm-accent/50 text-lm-accent",
    tip: "Showing current alerts from the National Weather Service API (api.weather.gov).",
  },
  demo: {
    label: "DEMO DATA",
    className: "border-lm-demo/50 text-lm-demo",
    tip: "Showing a labeled historical replay or sample data, not a current alert.",
  },
  stale: {
    label: "STALE DATA",
    className: "border-lm-stale/50 text-lm-stale",
    tip: "The National Weather Service did not respond, so this is the last copy we received. It may be out of date.",
  },
  offline: {
    label: "OFFLINE",
    className: "border-lm-neutral/50 text-foreground",
    tip: "We could not reach the National Weather Service and have no saved copy. Open the Hurricane Ida replay instead.",
  },
  simulation: {
    label: "SIMULATION",
    className: "border-lm-simulation/50 text-lm-simulation",
    tip: "A drawn area or sample warning for preparation. Simulation drafts cannot be exported.",
  },
};

function ageLabel(fetchedAt: string | null): string | null {
  if (!fetchedAt) return null;
  const minutes = Math.round((Date.now() - new Date(fetchedAt).getTime()) / 60_000);
  if (!Number.isFinite(minutes) || minutes < 0) return null;
  return minutes < 60 ? `${minutes} min old` : `${Math.round(minutes / 60)} h old`;
}

export function DataModeBadge({ mode: modeProp, className }: { mode?: DataMode; className?: string }) {
  const storeMode = useDataModeStore((s) => s.mode);
  const fetchedAt = useDataModeStore((s) => s.fetchedAt);
  const mode = modeProp ?? storeMode;
  const info = MODE_INFO[mode];
  const age = mode === "stale" ? ageLabel(fetchedAt) : null;

  return (
    <Tooltip>
      <TooltipTrigger
        className={cn(
          "inline-flex h-6 items-center rounded-sm border bg-transparent px-2 text-xs font-semibold",
          info.className,
          className,
        )}
        aria-label={`${info.label}${age ? `, ${age}` : ""}. ${info.tip}`}
      >
        {info.label}
        {age ? <span className="ml-1 font-normal">({age})</span> : null}
      </TooltipTrigger>
      <TooltipContent>{info.tip}</TooltipContent>
    </Tooltip>
  );
}
