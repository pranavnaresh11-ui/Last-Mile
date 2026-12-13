"use client";

import { Crosshair, Layers, Maximize, Minimize, Minus, Plus, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "cn";
import { useBaseMap, type Bounds } from "./BaseMap";
import { BASEMAPS, type BasemapId } from "./theme";

const POSITION = {
  "top-left": "top-3 left-3 items-start",
  "top-right": "top-3 right-3 items-end",
  "bottom-left": "bottom-3 left-3 items-start",
  "bottom-right": "bottom-9 right-3 items-end",
} as const;

/** A floating stack of controls in a map corner. Children are MapControlGroup, MapLegend, MapPanel... */
export function MapControls({ position = "top-right", className, children }: { position?: keyof typeof POSITION; className?: string; children: React.ReactNode }) {
  return <div className={cn("pointer-events-none absolute z-map flex flex-col gap-2 [&>*]:pointer-events-auto", POSITION[position], className)}>{children}</div>;
}

/** A bordered cluster of map buttons (zoom in / zoom out, or a single action). */
export function MapControlGroup({ label, className, children, orientation = "vertical" }: { label: string; className?: string; children: React.ReactNode; orientation?: "vertical" | "horizontal" }) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        "flex overflow-hidden rounded-lg border border-hairline bg-panel shadow-float",
        orientation === "vertical" ? "flex-col divide-y divide-hairline" : "divide-x divide-hairline",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** One map button: icon, accessible name, tooltip. `active` marks a toggled state (aria-pressed). */
export function MapControlButton({
  label,
  onClick,
  active,
  disabled,
  children,
  tooltipSide = "left",
}: {
  label: string;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  children: React.ReactNode;
  tooltipSide?: "left" | "right" | "top" | "bottom";
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        type="button"
        aria-label={label}
        aria-pressed={active}
        disabled={disabled}
        onClick={onClick}
        className={cn(
          "flex size-8 items-center justify-center text-steel outline-offset-[-2px] hover:bg-well hover:text-ink disabled:pointer-events-none disabled:opacity-40 [&_svg]:size-4",
          active && "bg-well text-signal",
        )}
      >
        {children}
      </TooltipTrigger>
      <TooltipContent side={tooltipSide}>{label}</TooltipContent>
    </Tooltip>
  );
}

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Zoom in, zoom out, and (optionally) locate / reset, wired to the surrounding <BaseMap>. */
export function MapZoomControls({ locateBounds, locateLabel = "Locate incident", resetView }: { /** Fit to the selected warning. */ locateBounds?: Bounds | null; locateLabel?: string; /** Home view for "Reset view". */ resetView?: { center: [number, number]; zoom: number } | { bounds: Bounds } }) {
  const { map } = useBaseMap();
  const duration = () => (reducedMotion() ? 0 : 300);
  return (
    <>
      <MapControlGroup label="Zoom">
        <MapControlButton label="Zoom in" onClick={() => map.zoomIn({ duration: duration() })}>
          <Plus aria-hidden />
        </MapControlButton>
        <MapControlButton label="Zoom out" onClick={() => map.zoomOut({ duration: duration() })}>
          <Minus aria-hidden />
        </MapControlButton>
      </MapControlGroup>
      {locateBounds || resetView ? (
        <MapControlGroup label="View">
          {locateBounds ? (
            <MapControlButton label={locateLabel} onClick={() => map.fitBounds(locateBounds, { padding: 48, duration: duration() * 2 })}>
              <Crosshair aria-hidden />
            </MapControlButton>
          ) : null}
          {resetView ? (
            <MapControlButton
              label="Reset view"
              onClick={() => {
                if ("bounds" in resetView) map.fitBounds(resetView.bounds, { padding: 48, duration: duration() * 2 });
                else map.easeTo({ center: resetView.center, zoom: resetView.zoom, bearing: 0, pitch: 0, duration: duration() * 2 });
              }}
            >
              <RotateCcw aria-hidden />
            </MapControlButton>
          ) : null}
        </MapControlGroup>
      ) : null}
    </>
  );
}

/** Fullscreen toggle for the element that wraps the map (pass its ref's current element getter). */
export function MapFullscreenButton({ target }: { target: () => HTMLElement | null }) {
  const [full, setFull] = useState(false);
  useEffect(() => {
    const onChange = () => setFull(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);
  const toggle = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void target()?.requestFullscreen?.();
  }, [target]);
  return (
    <MapControlGroup label="Fullscreen">
      <MapControlButton label={full ? "Exit fullscreen" : "Fullscreen"} onClick={toggle} active={full}>
        {full ? <Minimize aria-hidden /> : <Maximize aria-hidden />}
      </MapControlButton>
    </MapControlGroup>
  );
}

/** A floating panel on the map: layer list, legend, selected-feature details. */
export function MapPanel({ title, actions, className, children, as: Tag = "h2" }: { title?: React.ReactNode; actions?: React.ReactNode; className?: string; children: React.ReactNode; as?: "h2" | "h3" }) {
  return (
    <section className={cn("w-60 max-w-[calc(100vw-1.5rem)] rounded-xl border border-hairline bg-panel/95 shadow-float backdrop-blur-sm", className)}>
      {title ? (
        <div className="flex items-center justify-between gap-2 border-b border-hairline px-3 py-2">
          <Tag className="eyebrow">{title}</Tag>
          {actions}
        </div>
      ) : null}
      <div className="p-3">{children}</div>
    </section>
  );
}

export interface MapLayerOption {
  id: string;
  label: string;
  /** One line on what the layer shows and its source. */
  hint?: string;
  /** Unavailable layers stay listed with the reason; they are never silently hidden or faked. */
  disabledReason?: string;
}

/** Checkbox list for toggling map layers. Controlled: `visible` is the set of layer ids that are on. */
export function MapLayerList({ layers, visible, onToggle, label = "Map layers" }: { layers: MapLayerOption[]; visible: ReadonlySet<string>; onToggle: (id: string, on: boolean) => void; label?: string }) {
  return (
    <fieldset className="space-y-0.5">
      <legend className="sr-only">{label}</legend>
      {layers.map((l) => {
        const on = visible.has(l.id);
        return (
          <label key={l.id} className={cn("flex cursor-pointer items-start gap-2 rounded-md px-1.5 py-1.5 hover:bg-well/70", l.disabledReason && "cursor-not-allowed opacity-60 hover:bg-transparent")}>
            <input
              type="checkbox"
              className="mt-0.5 size-3.5 shrink-0 accent-[var(--lm-signal)]"
              checked={on && !l.disabledReason}
              disabled={Boolean(l.disabledReason)}
              onChange={(e) => onToggle(l.id, e.target.checked)}
            />
            <span className="min-w-0">
              <span className="block text-xs leading-4 font-medium text-ink">{l.label}</span>
              {l.disabledReason || l.hint ? <span className="block text-[0.6875rem] leading-4 text-steel">{l.disabledReason ?? l.hint}</span> : null}
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}

/** Radio list for the basemap. */
export function MapBasemapList({ value, onChange, options = ["dark", "dark-open", "streets"] }: { value: BasemapId; onChange: (id: BasemapId) => void; options?: BasemapId[] }) {
  return (
    <fieldset className="space-y-0.5">
      <legend className="sr-only">Basemap</legend>
      {options.map((id) => (
        <label key={id} className="flex cursor-pointer items-start gap-2 rounded-md px-1.5 py-1.5 hover:bg-well/70">
          <input type="radio" name="lm-basemap" className="mt-0.5 size-3.5 shrink-0 accent-[var(--lm-signal)]" checked={value === id} onChange={() => onChange(id)} />
          <span className="min-w-0">
            <span className="block text-xs leading-4 font-medium text-ink">{BASEMAPS[id].label}</span>
            <span className="block text-[0.6875rem] leading-4 text-steel">{BASEMAPS[id].provider}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

export interface LegendSwatch {
  label: string;
  color: string;
  /** "fill": filled box. "line": outline only. "dashed": dashed outline (simulated areas). */
  kind?: "fill" | "line" | "dashed";
}

/**
 * Map legend: discrete swatches and/or a stepped ramp with its labels. Always name the measure and the
 * source in `title` / `note` (for example "Share with potential language-access needs · ACS estimate").
 */
export function MapLegend({ title, swatches, ramp, note, className }: { title: string; swatches?: LegendSwatch[]; ramp?: { colors: readonly string[]; labels: string[] }; note?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("pointer-events-auto max-w-[16rem] space-y-2 rounded-lg border border-hairline bg-panel/95 p-2.5 text-[0.6875rem] leading-4 text-steel shadow-float backdrop-blur", className)}>
      <p className="font-medium text-ink">{title}</p>
      {ramp ? (
        <div>
          <div className="flex h-2 overflow-hidden rounded-sm" aria-hidden>
            {ramp.colors.map((c) => (
              <span key={c} className="flex-1" style={{ background: c }} />
            ))}
          </div>
          <ul className="mono mt-1 flex justify-between text-[0.6875rem]">
            {ramp.labels.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {swatches ? (
        <ul className="space-y-1">
          {swatches.map((s) => (
            <li key={s.label} className="flex items-center gap-2">
              <span
                aria-hidden
                className={cn("inline-block h-2.5 w-4 shrink-0 rounded-[2px]", s.kind === "dashed" && "border border-dashed", s.kind === "line" && "border-2")}
                style={s.kind === "line" || s.kind === "dashed" ? { borderColor: s.color } : { background: s.color }}
              />
              <span>{s.label}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {note ? <p>{note}</p> : null}
    </div>
  );
}

/** Small icon for a "Layers" popover trigger, exported so screens use the same glyph. */
export const MapLayersIcon = Layers;
