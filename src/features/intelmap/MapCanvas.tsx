"use client";

import { Marker, type MapGeoJSONFeature } from "maplibre-gl";
import { ArrowUpRight, Crosshair, Layers, Map as MapIcon, Maximize, Minimize, Minus, Plus, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "cn";
import type { FeatureCollection, Geometry } from "@/contracts";
import { formatCount } from "@/components/common/EstimateText";
import { BaseMap, GeoJsonLayer, useBaseMap, type GeoJsonLayerSpec } from "@/components/map/BaseMap";
import { MapBasemapList, MapControlButton, MapControlGroup, MapLayerList, MapLegend, type LegendSwatch, type MapLayerOption } from "@/components/map/MapControls";
import { MAP_COLORS, SIMULATION_PAINT, type BasemapId } from "@/components/map/theme";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { SAMPLE_AREA } from "@/features/prepare/config";
import { SHADING_SCALES, boundsOf, splitUnits, stepExpression, topVertex, unitProps, type Bounds, type Shading, type UnitProps } from "./logic";

export type MapLayerId = "warnings" | "boundaries" | "simulation";

export interface MapWarning {
  id: string;
  title: string;
  geometry: Geometry;
}

export interface MapCanvasProps {
  warnings: MapWarning[];
  selectedWarningId: string | null;
  units: FeatureCollection | null;
  selectedUnitId: string | null;
  shading: Shading;
  onShadingChange: (s: Shading) => void;
  layers: ReadonlySet<MapLayerId>;
  onLayerToggle: (id: MapLayerId, on: boolean) => void;
  basemap: BasemapId;
  onBasemapChange: (id: BasemapId) => void;
  onSelectUnit: (geoid: string | null) => void;
  onSelectWarning: (id: string) => void;
  onOpenIncident: (id: string) => void;
  /** Fit the view to these bounds when `key` changes (a unit picked in the panel or in search). */
  focus: { bounds: Bounds; key: number } | null;
  /** Pixels on the right covered by the inspector panel: the view is fitted to the left of it. */
  rightInset: number;
  /** Pixels at the top-left covered by the header card. */
  topInset: number;
  fullscreen: boolean;
  onToggleFullscreen: () => void;
  /** False on phones: fewer controls, no hover readout. */
  roomy: boolean;
  onStyleNote?: (note: string | null) => void;
  className?: string;
}

const EMPTY: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };
const HATCH_IMAGE = "lm-county-hatch";
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const SIMULATION_FEATURE: GeoJSON.Feature = {
  type: "Feature",
  properties: { name: "Preparedness sample area" },
  geometry: { type: "Polygon", coordinates: [[...SAMPLE_AREA, SAMPLE_AREA[0] as [number, number]]] },
};

const BOUNDARY_LAYERS: GeoJsonLayerSpec[] = [
  { id: "line", type: "line", paint: { "line-color": MAP_COLORS.offWhite, "line-opacity": ["interpolate", ["linear"], ["zoom"], 9, 0.06, 12, 0.22], "line-width": ["interpolate", ["linear"], ["zoom"], 9, 0.3, 13, 0.9] } },
];
const SIMULATION_LAYERS: GeoJsonLayerSpec[] = [
  { id: "fill", type: "fill", paint: SIMULATION_PAINT.fill },
  { id: "line", type: "line", paint: { ...SIMULATION_PAINT.line, "line-dasharray": [2, 2] } },
];
const OTHER_WARNING_LAYERS: GeoJsonLayerSpec[] = [
  { id: "fill", type: "fill", paint: { "fill-color": MAP_COLORS.crimson, "fill-opacity": 0.1 } },
  { id: "line", type: "line", paint: { "line-color": MAP_COLORS.crimson, "line-width": 1.5, "line-opacity": 0.75 } },
];
const SELECTED_WARNING_LINE: GeoJsonLayerSpec[] = [
  { id: "casing", type: "line", layout: { "line-join": "round" }, paint: { "line-color": MAP_COLORS.obsidian, "line-width": 6, "line-opacity": 0.8 } },
  { id: "line", type: "line", layout: { "line-join": "round" }, paint: { "line-color": MAP_COLORS.crimson, "line-width": 2.5 } },
];
const HOVER_LAYERS: GeoJsonLayerSpec[] = [{ id: "line", type: "line", paint: { "line-color": MAP_COLORS.offWhite, "line-width": 1.25, "line-opacity": 0.8 } }];
const SELECTED_UNIT_LAYERS: GeoJsonLayerSpec[] = [
  { id: "casing", type: "line", layout: { "line-join": "round" }, paint: { "line-color": MAP_COLORS.obsidian, "line-width": 5 } },
  { id: "line", type: "line", layout: { "line-join": "round" }, paint: { "line-color": MAP_COLORS.offWhite, "line-width": 2.25 } },
];

/** Diagonal hatch for county-level units, registered again after every basemap switch (setStyle drops images). */
function HatchImage() {
  const { map, styleEpoch } = useBaseMap();
  useEffect(() => {
    if (map.hasImage(HATCH_IMAGE)) return;
    const size = 16;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.strokeStyle = "rgba(250, 250, 250, 0.7)";
    ctx.lineWidth = 1.5;
    for (const offset of [-size, 0, size]) {
      ctx.beginPath();
      ctx.moveTo(offset, size);
      ctx.lineTo(offset + size, 0);
      ctx.stroke();
    }
    const img = ctx.getImageData(0, 0, size, size);
    map.addImage(HATCH_IMAGE, { width: size, height: size, data: new Uint8Array(img.data.buffer) }, { pixelRatio: 2 });
  }, [map, styleEpoch]);
  return null;
}

/** Hands its children the id of the basemap's first label layer, so data draws under place and road names. */
function UnderLabels({ children }: { children: (beforeId: string | undefined) => React.ReactNode }) {
  const { map, styleEpoch } = useBaseMap();
  const beforeId = useMemo(() => {
    void styleEpoch;
    return map.getStyle()?.layers?.find((l) => l.type === "symbol")?.id;
  }, [map, styleEpoch]);
  return <>{children(beforeId)}</>;
}

/** An HTML label pinned to a map coordinate. Mouse-only shortcut: the same action is always in the panel. */
function MapMarker({ lngLat, children }: { lngLat: [number, number]; children: React.ReactNode }) {
  const { map } = useBaseMap();
  const [el] = useState(() => document.createElement("div"));
  const [lng, lat] = lngLat;
  useEffect(() => {
    const marker = new Marker({ element: el, anchor: "bottom", offset: [0, -6] }).setLngLat([lng, lat]).addTo(map);
    return () => {
      marker.remove();
    };
  }, [map, el, lng, lat]);
  return createPortal(children, el);
}

/** Refits the view when the panel or the search asks for it. */
function FocusController({ focus, padding }: { focus: MapCanvasProps["focus"]; padding: { top: number; bottom: number; left: number; right: number } }) {
  const { map } = useBaseMap();
  const key = focus?.key ?? 0;
  useEffect(() => {
    if (!focus) return;
    map.fitBounds(focus.bounds, { padding, maxZoom: 13.5, duration: reducedMotion() ? 0 : 500 });
    // Only a new request (key) moves the map; padding changes alone do not.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, key]);
  return null;
}

const POPOVER_BUTTON = "flex size-8 items-center justify-center text-steel outline-offset-[-2px] hover:bg-well hover:text-ink aria-expanded:bg-well aria-expanded:text-signal [&_svg]:size-4";

const SHADING_OPTIONS: { id: Shading; label: string; hint: string }[] = [
  { id: "lep_share", label: "Limited English share", hint: "Share of people 5+ who speak English less than \"very well\". ACS estimate" },
  { id: "gap_people", label: "Communication gap", hint: "Estimated people who speak a language other than English or Spanish. ACS estimate" },
  { id: "none", label: "No shading", hint: "Outlines only" },
];

const LAYER_OPTIONS: MapLayerOption[] = [
  { id: "warnings", label: "NWS warning areas", hint: "Polygons from the National Weather Service" },
  { id: "boundaries", label: "Census tract boundaries", hint: "U.S. Census Bureau cartographic boundaries" },
  { id: "simulation", label: "Preparedness sample area", hint: "SIMULATION: a made-up area from Preparedness, not a warning" },
  { id: "density", label: "Population density", disabledReason: "Not available: the Census unit feed carries shares, not population per unit" },
  { id: "language", label: "Language by tract", disabledReason: "Not available as a layer. Click a tract to see its languages" },
];

function Toolbar({
  warningBounds,
  allBounds,
  padding,
  props,
}: {
  warningBounds: Bounds | null;
  allBounds: Bounds | null;
  padding: { top: number; bottom: number; left: number; right: number };
  props: MapCanvasProps;
}) {
  const { map } = useBaseMap();
  const duration = () => (reducedMotion() ? 0 : 300);
  const visible = useMemo(() => new Set<string>(props.layers), [props.layers]);
  return (
    <div className="pointer-events-none absolute top-3 z-map flex flex-col items-end gap-2 [&>*]:pointer-events-auto" style={{ right: props.rightInset + 12 }}>
      <MapControlGroup label="Zoom">
        <MapControlButton label="Zoom in" onClick={() => map.zoomIn({ duration: duration() })}>
          <Plus aria-hidden />
        </MapControlButton>
        <MapControlButton label="Zoom out" onClick={() => map.zoomOut({ duration: duration() })}>
          <Minus aria-hidden />
        </MapControlButton>
      </MapControlGroup>
      <MapControlGroup label="View">
        <MapControlButton label="Locate incident" disabled={!warningBounds} onClick={() => warningBounds && map.fitBounds(warningBounds, { padding, duration: duration() * 2 })}>
          <Crosshair aria-hidden />
        </MapControlButton>
        <MapControlButton
          label="Reset view"
          onClick={() => {
            props.onSelectUnit(null);
            const b = allBounds ?? warningBounds;
            if (b) map.fitBounds(b, { padding, bearing: 0, pitch: 0, duration: duration() * 2 });
            else map.easeTo({ center: [-98.5, 39.8], zoom: 3, bearing: 0, pitch: 0, duration: duration() * 2 });
          }}
        >
          <RotateCcw aria-hidden />
        </MapControlButton>
      </MapControlGroup>
      <MapControlGroup label="Layers and basemap">
        <Popover>
          <PopoverTrigger aria-label="Layers" title="Layers" className={POPOVER_BUTTON}>
            <Layers aria-hidden />
          </PopoverTrigger>
          <PopoverContent side="left" align="start" sideOffset={8} className="w-72 gap-3 p-3">
            <div>
              <PopoverTitle className="eyebrow mb-1.5 px-1.5">Shade Census units by</PopoverTitle>
              <fieldset className="space-y-0.5">
                <legend className="sr-only">Shade Census units by</legend>
                {SHADING_OPTIONS.map((o) => (
                  <label key={o.id} className="flex cursor-pointer items-start gap-2 rounded-md px-1.5 py-1.5 hover:bg-well/70">
                    <input type="radio" name="lm-shading" className="mt-0.5 size-3.5 shrink-0 accent-[var(--lm-signal)]" checked={props.shading === o.id} onChange={() => props.onShadingChange(o.id)} />
                    <span className="min-w-0">
                      <span className="block text-xs leading-4 font-medium text-ink">{o.label}</span>
                      <span className="block text-[0.6875rem] leading-4 text-steel">{o.hint}</span>
                    </span>
                  </label>
                ))}
              </fieldset>
            </div>
            <div className="border-t border-hairline pt-3">
              <p className="eyebrow mb-1.5 px-1.5">Layers</p>
              <MapLayerList layers={LAYER_OPTIONS} visible={visible} onToggle={(id, on) => props.onLayerToggle(id as MapLayerId, on)} />
            </div>
          </PopoverContent>
        </Popover>
        {props.roomy ? (
          <Popover>
            <PopoverTrigger aria-label="Basemap" title="Basemap" className={POPOVER_BUTTON}>
              <MapIcon aria-hidden />
            </PopoverTrigger>
            <PopoverContent side="left" align="start" sideOffset={8} className="w-72 p-3">
              <PopoverTitle className="eyebrow mb-1.5 px-1.5">Basemap</PopoverTitle>
              <MapBasemapList value={props.basemap} onChange={props.onBasemapChange} />
            </PopoverContent>
          </Popover>
        ) : null}
      </MapControlGroup>
      {props.roomy ? (
        <MapControlGroup label="Fullscreen">
          <MapControlButton label={props.fullscreen ? "Exit fullscreen" : "Fullscreen"} onClick={props.onToggleFullscreen} active={props.fullscreen}>
            {props.fullscreen ? <Minimize aria-hidden /> : <Maximize aria-hidden />}
          </MapControlButton>
        </MapControlGroup>
      ) : null}
    </div>
  );
}

/**
 * The Intelligence Map canvas: Census units shaded by a real ACS measure, county-level units hatched,
 * NWS warning polygons in crimson, an optional simulated area (dashed), and floating controls.
 * Selection is owned by the screen, so the map and the panel always show the same warning and unit.
 */
export default function MapCanvas(props: MapCanvasProps) {
  const { warnings, selectedWarningId, units, selectedUnitId, shading, layers, basemap, rightInset, topInset, roomy } = props;
  const { onSelectUnit, onSelectWarning, onOpenIncident } = props;
  const [hover, setHover] = useState<UnitProps | null>(null);

  const split = useMemo(() => splitUnits(units), [units]);
  const selected = useMemo(() => warnings.find((w) => w.id === selectedWarningId) ?? null, [warnings, selectedWarningId]);
  const others = useMemo<GeoJSON.FeatureCollection>(
    () => ({ type: "FeatureCollection", features: warnings.filter((w) => w.id !== selectedWarningId).map((w) => ({ type: "Feature", geometry: w.geometry as GeoJSON.Geometry, properties: { id: w.id, title: w.title } })) }),
    [warnings, selectedWarningId],
  );
  const selectedFeature = useMemo<GeoJSON.Feature | null>(() => (selected ? { type: "Feature", geometry: selected.geometry as GeoJSON.Geometry, properties: { id: selected.id } } : null), [selected]);
  const warningBounds = useMemo(() => (selected ? boundsOf(selected.geometry.coordinates) : null), [selected]);
  const allBounds = useMemo(() => (warnings.length > 1 ? boundsOf(warnings.map((w) => w.geometry.coordinates)) : null), [warnings]);
  const labelAt = useMemo(() => (selected ? topVertex(selected.geometry.coordinates) : null), [selected]);
  const padding = useMemo(() => ({ top: roomy ? 56 : 24, bottom: roomy ? 56 : 24, left: roomy ? Math.min(48, topInset) : 24, right: rightInset + (roomy ? 72 : 24) }), [roomy, rightInset, topInset]);

  const scale = shading === "none" ? null : SHADING_SCALES[shading];
  const tractLayers = useMemo<GeoJsonLayerSpec[]>(
    () => [{ id: "fill", type: "fill", paint: scale ? { "fill-color": stepExpression(scale) as never, "fill-opacity": 0.72 } : { "fill-color": MAP_COLORS.offWhite, "fill-opacity": 0.02 } }],
    [scale],
  );
  const countyLayers = useMemo<GeoJsonLayerSpec[]>(
    () => [
      { id: "fill", type: "fill", paint: scale ? { "fill-color": stepExpression(scale) as never, "fill-opacity": 0.16 } : { "fill-color": MAP_COLORS.offWhite, "fill-opacity": 0.02 } },
      { id: "hatch", type: "fill", paint: { "fill-pattern": HATCH_IMAGE, "fill-opacity": 0.22 } },
      { id: "line", type: "line", paint: { "line-color": MAP_COLORS.offWhite, "line-opacity": 0.35, "line-width": 1, "line-dasharray": [3, 2] } },
    ],
    [scale],
  );
  const selectedWarningFill = useMemo<GeoJsonLayerSpec[]>(() => [{ id: "fill", type: "fill", paint: { "fill-color": MAP_COLORS.crimson, "fill-opacity": scale ? 0.05 : 0.14 } }], [scale]);

  const hoverFeature = useMemo(() => (hover ? ((split.byId.get(hover.geoid) as unknown as GeoJSON.Feature | undefined) ?? null) : null), [hover, split]);
  const selectedUnitFeature = useMemo(() => (selectedUnitId ? ((split.byId.get(selectedUnitId) as unknown as GeoJSON.Feature | undefined) ?? null) : null), [selectedUnitId, split]);

  const onUnitClick = useCallback((f: MapGeoJSONFeature) => onSelectUnit(unitProps(f).geoid || null), [onSelectUnit]);
  const onUnitHover = useCallback((f: MapGeoJSONFeature | null) => {
    const next = f ? unitProps(f) : null;
    setHover((prev) => (prev?.geoid === next?.geoid ? prev : next));
  }, []);
  const onOtherClick = useCallback((f: MapGeoJSONFeature) => onSelectWarning(String(f.properties.id)), [onSelectWarning]);
  const onSelectedLineClick = useCallback((f: MapGeoJSONFeature) => onOpenIncident(String(f.properties.id)), [onOpenIncident]);

  const showWarnings = layers.has("warnings");
  const swatches: LegendSwatch[] = [];
  if (showWarnings && warnings.length > 0) swatches.push({ label: "NWS warning area", color: MAP_COLORS.crimson, kind: "line" });
  if (layers.has("simulation")) swatches.push({ label: "Simulated area (not a warning)", color: MAP_COLORS.offWhite, kind: "dashed" });

  return (
    <BaseMap basemap={basemap} bounds={warningBounds} padding={padding} onStyleNote={props.onStyleNote} className={props.className}>
      <HatchImage />
      <FocusController focus={props.focus} padding={padding} />

      <UnderLabels>
        {(beforeId) => (
          <>
            <GeoJsonLayer id="lm-tracts" beforeId={beforeId} data={split.tracts as unknown as GeoJSON.FeatureCollection} layers={tractLayers} onClick={onUnitClick} onHover={roomy ? onUnitHover : undefined} />
            <GeoJsonLayer id="lm-counties" beforeId={beforeId} data={split.counties as unknown as GeoJSON.FeatureCollection} layers={countyLayers} onClick={onUnitClick} onHover={roomy ? onUnitHover : undefined} />
            <GeoJsonLayer id="lm-boundaries" beforeId={beforeId} data={split.tracts as unknown as GeoJSON.FeatureCollection} layers={BOUNDARY_LAYERS} visible={layers.has("boundaries")} />
            <GeoJsonLayer id="lm-simulation" beforeId={beforeId} data={SIMULATION_FEATURE} layers={SIMULATION_LAYERS} visible={layers.has("simulation")} />
            <GeoJsonLayer id="lm-warnings" beforeId={beforeId} data={others} layers={OTHER_WARNING_LAYERS} visible={showWarnings} onClick={onOtherClick} />
            <GeoJsonLayer id="lm-warning-fill" beforeId={beforeId} data={selectedFeature} layers={selectedWarningFill} visible={showWarnings} />
            <GeoJsonLayer id="lm-warning-line" beforeId={beforeId} data={selectedFeature} layers={SELECTED_WARNING_LINE} visible={showWarnings} onClick={onSelectedLineClick} />
            <GeoJsonLayer id="lm-hover" beforeId={beforeId} data={hoverFeature ?? EMPTY} layers={HOVER_LAYERS} />
            <GeoJsonLayer id="lm-unit-selected" beforeId={beforeId} data={selectedUnitFeature ?? EMPTY} layers={SELECTED_UNIT_LAYERS} />
          </>
        )}
      </UnderLabels>

      {selected && labelAt && showWarnings ? (
        <MapMarker lngLat={labelAt}>
          <button
            type="button"
            tabIndex={-1}
            onClick={() => onOpenIncident(selected.id)}
            className="group/label flex max-w-56 items-center gap-1.5 rounded-md border border-crimson/60 bg-panel/95 py-1 pr-1.5 pl-2 text-[0.6875rem] leading-4 font-medium text-ink shadow-float backdrop-blur-sm hover:border-crimson hover:bg-well"
          >
            <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-crimson" />
            <span className="truncate">{selected.title}</span>
            <span className="flex shrink-0 items-center gap-0.5 text-steel group-hover/label:text-ink">
              Open incident
              <ArrowUpRight aria-hidden className="size-3" />
            </span>
          </button>
        </MapMarker>
      ) : null}

      <Toolbar warningBounds={warningBounds} allBounds={allBounds} padding={padding} props={props} />

      {roomy && hover ? (
        <div className="pointer-events-none absolute bottom-3 left-1/2 z-map max-w-[min(34rem,60%)] -translate-x-1/2 rounded-lg border border-hairline bg-panel/95 px-3 py-1.5 text-xs text-steel shadow-float backdrop-blur-sm" style={{ marginLeft: -rightInset / 2 }}>
          <span className="font-medium text-ink">{hover.name}</span>
          <span className="mx-1.5 text-steel/80">·</span>
          <span className="tabular">{(hover.lepShare * 100).toFixed(1)}% with potential language-access needs</span>
          <span className="mx-1.5 text-steel/80">·</span>
          <span className="tabular">{hover.lepOtherThanSpanish < 100 ? "under 100" : `≈ ${formatCount(hover.lepOtherThanSpanish)}`} est. other than English or Spanish</span>
          {hover.isCounty ? <span className="ml-1.5 text-hazard">County estimate</span> : null}
        </div>
      ) : null}

      <div className={cn("pointer-events-none absolute bottom-3 left-3 z-map", !roomy && "bottom-2 left-2")}>
        <div data-testid="map-legend">
          <MapLegend
            title={scale ? scale.title : "Census units (no shading)"}
            ramp={scale ? { colors: scale.colors, labels: scale.labels } : undefined}
            swatches={swatches.length > 0 ? swatches : undefined}
            note={
              <>
                {split.counties.features.length > 0 ? (
                  <span className="mb-1 flex items-center gap-2">
                    <span aria-hidden className="inline-block h-2.5 w-4 shrink-0 rounded-[2px] border border-dashed border-ink/50" style={{ backgroundImage: "repeating-linear-gradient(135deg, rgba(250,250,250,0.55) 0 1.5px, transparent 1.5px 5px)" }} />
                    <span>County estimate (lower precision)</span>
                  </span>
                ) : null}
                {roomy && scale ? <span className="block">Estimates, not counts. Brighter is higher.</span> : null}
              </>
            }
          />
        </div>
      </div>
    </BaseMap>
  );
}
