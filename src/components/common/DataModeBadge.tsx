"use client";

import { CircleDot, FlaskConical, History, Radio, WifiOff, type LucideIcon } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { DataMode } from "@/contracts";
import { useDataModeStore } from "@/stores/dataMode";
import { cn } from "cn";

const MODE_INFO: Record<DataMode, { label: string; Icon: LucideIcon; className: string; tip: string }> = {
  live: {
    label: "LIVE DATA",
    Icon: Radio,
    className: "border-hairline bg-well text-ink",
    tip: "Showing current alerts from the National Weather Service API (api.weather.gov).",
  },
  demo: {
    label: "DEMO DATA",
    Icon: CircleDot,
    className: "border-lm-demo/50 bg-lm-demo/10 text-lm-demo",
    tip: "Showing a labeled historical replay or sample data, not a current alert.",
  },
  stale: {
    label: "STALE DATA",
    Icon: History,
    className: "border-lm-stale/50 bg-lm-stale/10 text-lm-stale",
    tip: "The National Weather Service did not respond, so this is the last copy we received. It may be out of date.",
  },
  offline: {
    label: "OFFLINE",
    Icon: WifiOff,
    className: "border-hairline bg-well text-steel",
    tip: "We could not reach the National Weather Service and have no saved copy. Open the Hurricane Ida replay instead.",
  },
  simulation: {
    label: "SIMULATION",
    Icon: FlaskConical,
    className: "border-dashed border-lm-simulation/70 bg-well text-ink",
    tip: "A drawn area or sample warning for preparation. Simulation drafts cannot be exported.",
  },
};

function ageLabel(fetchedAt: string | null): string | null {
  if (!fetchedAt) return null;
  const minutes = Math.round((Date.now() - new Date(fetchedAt).getTime()) / 60_000);
  if (!Number.isFinite(minutes) || minutes < 0) return null;
  return minutes < 60 ? `${minutes} min old` : `${Math.round(minutes / 60)} h old`;
}

/**
 * What kind of data is on screen: LIVE DATA, DEMO DATA, STALE DATA (with its age), OFFLINE or SIMULATION.
 * Without a `mode` prop it follows the data-mode store, which pages set from the data they actually loaded.
 */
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
          "inline-flex h-6 shrink-0 items-center gap-1.5 rounded-md border px-2 text-[0.6875rem] font-semibold tracking-[0.05em] whitespace-nowrap",
          info.className,
          className,
        )}
        aria-label={`${info.label}${age ? `, ${age}` : ""}. ${info.tip}`}
      >
        <info.Icon aria-hidden className="size-3" />
        {info.label}
        {age ? <span className="mono font-normal tracking-normal">({age})</span> : null}
      </TooltipTrigger>
      <TooltipContent side="bottom">{info.tip}</TooltipContent>
    </Tooltip>
  );
}
