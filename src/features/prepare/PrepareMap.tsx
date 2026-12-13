"use client";

import { Check, FlaskConical, Trash2, Undo2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FeatureCollection, Geometry } from "@/contracts";
import { formatCount } from "@/components/common/EstimateText";
import { BaseMap, GeoJsonLayer, useBaseMap, type GeoJsonLayerSpec } from "@/components/map/BaseMap";
import { MapBasemapList, MapControlButton, MapControlGroup, MapControls, MapLayerList, MapLayersIcon, MapLegend, MapPanel, MapZoomControls, type LegendSwatch } from "@/components/map/MapControls";
import { MAP_COLORS, SEQUENTIAL_RAMP, SIMULATION_PAINT, type BasemapId } from "@/components/map/theme";
import { percent } from "@/features/alert/labels";
import { geometryBounds, stepExpression } from "@/features/map/shading";
import { cn } from "cn";
import { START_VIEW } from "./config";
import type { Vertex } from "./logic";

const HATCH_ID = "lm-county-hatch";

export interface SelectedUnit {
  geoid: string;
  name: string;
  lepShare: number | null;
  lepOtherThanSpanish: number | null;
  fraction: number | null;
}

export interface PrepareMapProps {
  vertices: Vertex[];
  geometry: Geometry | null;
  onAdd: (v: Vertex) => void;
  onClose: () => void;
  onUndo: () => void;
  onClear: () => void;
  /** Why "Close shape" is unavailable right now (too few corners, a shape that crosses itself). */
  closeBlocker: string | null;
  units: FeatureCollection | undefined;
  unitsLevel: "tract" | "county" | "none" | undefined;
  unitsLoading: boolean;
  unitsError: boolean;
  onStyleNote?: (note: string | null) => void;
}

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

const UNIT_LAYERS: GeoJsonLayerSpec[] = [
  { id: "fill", type: "fill", paint: { "fill-color": stepExpression() as never, "fill-opacity": 0.72 } },
  { id: "line", type: "line", paint: { "line-color": MAP_COLORS.obsidian, "line-width": 0.5 } },
];
const HATCH_LAYERS: GeoJsonLayerSpec[] = [{ id: "hatch", type: "fill", paint: { "fill-pattern": HATCH_ID, "fill-opacity": 0.55 } }];
const SELECTED_LAYERS: GeoJsonLayerSpec[] = [{ id: "line", type: "line", paint: { "line-color": MAP_COLORS.offWhite, "line-width": 2 } }];
const AREA_LAYERS: GeoJsonLayerSpec[] = [
  { id: "fill", type: "fill", paint: SIMULATION_PAINT.fill },
  { id: "casing", type: "line", paint: { "line-color": MAP_COLORS.obsidian, "line-width": 4.5, "line-opacity": 0.75 } },
  { id: "line", type: "line", paint: SIMULATION_PAINT.line as never },
];
const PATH_LAYERS: GeoJsonLayerSpec[] = [
  { id: "line", type: "line", filter: ["==", ["get", "role"], "path"], paint: { "line-color": MAP_COLORS.offWhite, "line-width": 1.75 } },
  { id: "rubber", type: "line", filter: ["==", ["get", "role"], "rubber"], paint: { "line-color": MAP_COLORS.steel, "line-width": 1.25, "line-dasharray": [2, 2] } },
];
const POINT_LAYERS: GeoJsonLayerSpec[] = [
  { id: "points", type: "circle", paint: SIMULATION_PAINT.point },
  { id: "first", type: "circle", filter: ["==", ["get", "first"], true], paint: { "circle-radius": 7, "circle-color": "rgba(0,0,0,0)", "circle-stroke-color": MAP_COLORS.offWhite, "circle-stroke-width": 1.25 } },
];

/** A diagonal off-white hatch, registered again after each basemap switch (setStyle drops images). */
function HatchImage() {
  const { map, styleEpoch } = useBaseMap();
  useEffect(() => {
    if (map.hasImage(HATCH_ID)) return;
    const size = 8;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.strokeStyle = MAP_COLORS.offWhite;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, size);
    ctx.lineTo(size, 0);
    ctx.moveTo(-1, 1);
    ctx.lineTo(1, -1);
    ctx.moveTo(size - 1, size + 1);
    ctx.lineTo(size + 1, size - 1);
    ctx.stroke();
    map.addImage(HATCH_ID, ctx.getImageData(0, 0, size, size));
  }, [map, styleEpoch]);
  return null;
}

/**
 * Click-to-add drawing (spec 16.10: custom code, no draw library). While the shape is open: click adds a
 * corner, double-click or Enter closes it, Backspace removes the last corner, Escape clears. A dashed line
 * follows the pointer. Keyboard users have the same actions as buttons, and ready-made sample areas.
 */
function DrawTool({ vertices, closed, onAdd, onClose, onUndo, onClear }: { vertices: Vertex[]; closed: boolean; onAdd: (v: Vertex) => void; onClose: () => void; onUndo: () => void; onClear: () => void }) {
  const { map } = useBaseMap();
  const handlers = useRef({ onAdd, onClose, onUndo, onClear, closed });
  const [cursor, setCursor] = useState<Vertex | null>(null);

  useEffect(() => {
    handlers.current = { onAdd, onClose, onUndo, onClear, closed };
  }, [onAdd, onClose, onUndo, onClear, closed]);

  useEffect(() => {
    let frame = 0;
    const click = (e: { lngLat: { lng: number; lat: number } }) => {
      if (!handlers.current.closed) handlers.current.onAdd([e.lngLat.lng, e.lngLat.lat]);
    };
    const dbl = (e: { preventDefault: () => void }) => {
      if (handlers.current.closed) return;
      e.preventDefault();
      handlers.current.onClose();
    };
    const move = (e: { lngLat: { lng: number; lat: number } }) => {
      if (handlers.current.closed) return;
      cancelAnimationFrame(frame);
      const next: Vertex = [e.lngLat.lng, e.lngLat.lat];
      frame = requestAnimationFrame(() => setCursor(next));
    };
    const out = () => setCursor(null);
    const key = (e: KeyboardEvent) => {
      if (handlers.current.closed) return;
      if (e.key === "Enter") handlers.current.onClose();
      else if (e.key === "Backspace") handlers.current.onUndo();
      else if (e.key === "Escape") handlers.current.onClear();
    };
    const canvas = map.getCanvas();
    map.on("click", click);
    map.on("dblclick", dbl);
    map.on("mousemove", move);
    map.on("mouseout", out);
    canvas.addEventListener("keydown", key);
    return () => {
      cancelAnimationFrame(frame);
      try {
        map.off("click", click);
        map.off("dblclick", dbl);
        map.off("mousemove", move);
        map.off("mouseout", out);
        canvas.removeEventListener("keydown", key);
      } catch {
        /* map already destroyed */
      }
    };
  }, [map]);

  // Crosshair while the shape is open.
  useEffect(() => {
    const canvas = map.getCanvas();
    canvas.style.cursor = closed ? "" : "crosshair";
    return () => {
      try {
        canvas.style.cursor = "";
      } catch {
        /* map already destroyed */
      }
    };
  }, [map, closed]);

  const path = useMemo<GeoJSON.FeatureCollection>(() => {
    const features: GeoJSON.Feature[] = [];
    if (!closed && vertices.length >= 2) features.push({ type: "Feature", geometry: { type: "LineString", coordinates: vertices }, properties: { role: "path" } });
    const last = vertices.at(-1);
    if (!closed && last && cursor) {
      features.push({ type: "Feature", geometry: { type: "LineString", coordinates: [last, cursor] }, properties: { role: "rubber" } });
      if (vertices.length >= 2) features.push({ type: "Feature", geometry: { type: "LineString", coordinates: [cursor, vertices[0]!] }, properties: { role: "rubber" } });
    }
    return { type: "FeatureCollection", features };
  }, [vertices, closed, cursor]);

  const points = useMemo<GeoJSON.FeatureCollection>(
    () => ({
      type: "FeatureCollection",
      features: vertices.map((v, i) => ({ type: "Feature", geometry: { type: "Point", coordinates: v }, properties: { first: i === 0 && !closed } })),
    }),
    [vertices, closed],
  );

  return (
    <>
      <GeoJsonLayer id="sim-path" data={path} layers={PATH_LAYERS} />
      <GeoJsonLayer id="sim-points" data={points} layers={POINT_LAYERS} />
    </>
  );
}

const toolBtn =
  "inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-ink outline-offset-0 hover:bg-well disabled:pointer-events-none disabled:opacity-40 [&_svg]:size-3.5";

export default function PrepareMap({ vertices, geometry, onAdd, onClose, onUndo, onClear, closeBlocker, units, unitsLevel, unitsLoading, unitsError, onStyleNote }: PrepareMapProps) {
  const closed = geometry !== null;
  const [basemap, setBasemap] = useState<BasemapId>("dark");
  const [layersOpen, setLayersOpen] = useState(false);
  const [visible, setVisible] = useState<ReadonlySet<string>>(() => new Set(["area", "units"]));
  const [selected, setSelected] = useState<{ unit: SelectedUnit; feature: GeoJSON.Feature } | null>(null);

  const bounds = useMemo(() => (geometry ? geometryBounds(geometry) : null), [geometry]);
  const area = useMemo<GeoJSON.Feature | null>(() => (geometry ? ({ type: "Feature", geometry, properties: {} } as unknown as GeoJSON.Feature) : null), [geometry]);
  const unitData = (closed && units ? units : null) as unknown as GeoJSON.FeatureCollection | null;
  const county = closed && unitsLevel === "county";
  const hasUnits = Boolean(unitData && unitData.features.length > 0);

  // A tract picked on the map belongs to one area: drop it when the area changes.
  const areaKey = bounds ? bounds.flat().join(",") : "";
  const [selectedFor, setSelectedFor] = useState(areaKey);
  if (selectedFor !== areaKey) {
    setSelectedFor(areaKey);
    setSelected(null);
  }

  const pick = useCallback((f: { properties: Record<string, unknown> | null; geometry: GeoJSON.Geometry }) => {
    const p = f.properties ?? {};
    const geoid = String(p.geoid ?? "");
    setSelected({
      unit: { geoid, name: String(p.name ?? "Census area"), lepShare: num(p.lepShare), lepOtherThanSpanish: num(p.lepOtherThanSpanish), fraction: num(p.fraction) },
      feature: { type: "Feature", geometry: f.geometry, properties: {} },
    });
  }, []);

  const toggle = (id: string, on: boolean) =>
    setVisible((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  const swatches: LegendSwatch[] = [{ label: "Simulated area (not a real warning)", color: MAP_COLORS.offWhite, kind: "dashed" }];
  const status = closed
    ? `Area closed · ${vertices.length} corners`
    : vertices.length === 0
      ? "Click the map to place the first corner"
      : `${vertices.length} ${vertices.length === 1 ? "corner" : "corners"} placed${vertices.length < 3 ? " · at least 3 needed" : ""}`;

  return (
    <BaseMap basemap={basemap} center={START_VIEW.center} zoom={START_VIEW.zoom} bounds={bounds} padding={{ top: 84, bottom: 72, left: 40, right: 56 }} doubleClickZoom={false} onStyleNote={onStyleNote} className="h-full w-full">
      <HatchImage />
      <GeoJsonLayer id="sim-units" data={unitData} layers={UNIT_LAYERS} visible={visible.has("units")} onClick={closed ? pick : undefined} />
      <GeoJsonLayer id="sim-units-hatch" data={county ? unitData : null} layers={HATCH_LAYERS} visible={visible.has("units")} />
      <GeoJsonLayer id="sim-unit-selected" data={selected && visible.has("units") ? selected.feature : null} layers={SELECTED_LAYERS} />
      <GeoJsonLayer id="sim-area" data={area} layers={AREA_LAYERS} visible={visible.has("area")} />
      <DrawTool vertices={vertices} closed={closed} onAdd={onAdd} onClose={onClose} onUndo={onUndo} onClear={onClear} />

      <MapControls position="top-left" className="right-14 sm:right-auto">
        <div role="group" aria-label="Draw a simulated area" className="max-w-full rounded-xl border border-dashed border-steel/60 bg-panel/95 shadow-float backdrop-blur-sm">
          <div className="flex flex-wrap items-center gap-x-1 gap-y-0.5 p-1">
            <span className="inline-flex h-7 items-center gap-1.5 pr-1.5 pl-2 text-[0.6875rem] font-semibold tracking-[0.06em] text-ink uppercase">
              <FlaskConical aria-hidden className="size-3.5 text-steel" />
              Simulated area
            </span>
            <span aria-hidden className="hidden h-4 w-px bg-hairline sm:block" />
            <button type="button" className={toolBtn} onClick={onUndo} disabled={closed || vertices.length === 0}>
              <Undo2 aria-hidden />
              Undo<span className="sr-only"> last corner</span>
            </button>
            <button type="button" className={cn(toolBtn, !closed && !closeBlocker && "bg-signal text-primary-foreground hover:bg-signal/85")} onClick={onClose} disabled={closed || closeBlocker !== null}>
              <Check aria-hidden />
              Close shape
            </button>
            <button type="button" className={toolBtn} onClick={onClear} disabled={vertices.length === 0}>
              <Trash2 aria-hidden />
              Clear<span className="sr-only"> area</span>
            </button>
          </div>
          <p role="status" className="border-t border-hairline px-2.5 py-1.5 text-[0.6875rem] leading-4 text-steel">
            {status}
            {!closed && vertices.length >= 3 && closeBlocker ? <span className="block text-hazard">{closeBlocker}</span> : null}
            {!closed && vertices.length >= 3 && !closeBlocker ? <span className="hidden sm:inline"> · double-click or press Enter to close</span> : null}
          </p>
        </div>
      </MapControls>

      <MapControls position="top-right">
        <MapZoomControls locateBounds={bounds} locateLabel="Fit to the simulated area" resetView={START_VIEW} />
        <MapControlGroup label="Layers">
          <MapControlButton label={layersOpen ? "Hide layers" : "Layers and basemap"} onClick={() => setLayersOpen((v) => !v)} active={layersOpen}>
            <MapLayersIcon aria-hidden />
          </MapControlButton>
        </MapControlGroup>
        {layersOpen ? (
          <MapPanel title="Layers" as="h3" actions={<button type="button" aria-label="Close layers" onClick={() => setLayersOpen(false)} className="rounded p-0.5 text-steel hover:text-ink"><X aria-hidden className="size-3.5" /></button>}>
            <MapLayerList
              layers={[
                { id: "area", label: "Simulated area", hint: "The shape you drew" },
                {
                  id: "units",
                  label: "Census areas",
                  hint: "Shaded by share with potential language-access needs",
                  disabledReason: !closed ? "Close a shape to load Census areas" : unitsError ? "Census areas could not be loaded" : unitsLoading ? "Loading Census areas" : !hasUnits ? "No Census areas for this shape in this build" : undefined,
                },
              ]}
              visible={visible}
              onToggle={toggle}
            />
            <p className="eyebrow mt-3 mb-1 px-1.5">Basemap</p>
            <MapBasemapList value={basemap} onChange={setBasemap} />
          </MapPanel>
        ) : null}
      </MapControls>

      <MapControls position="bottom-left" className="hidden sm:flex">
        {hasUnits && visible.has("units") ? (
          <MapLegend
            title="Share with potential language-access needs"
            ramp={{ colors: SEQUENTIAL_RAMP, labels: ["under 5%", "30% or more"] }}
            swatches={county ? [...swatches, { label: "County estimate (hatched): lower precision", color: MAP_COLORS.offWhite, kind: "line" }] : swatches}
            note="ACS estimate by Census area. Darker is lower, brighter is higher."
          />
        ) : (
          <MapLegend title="Legend" swatches={swatches} note={closed ? (unitsLoading ? "Loading Census areas." : undefined) : "Census shading appears once the shape is closed."} />
        )}
      </MapControls>

      {selected ? (
        <MapControls position="bottom-right" className="max-sm:right-3 max-sm:left-3 max-sm:items-stretch">
          <MapPanel
            title={county ? "Selected county" : "Selected Census tract"}
            as="h3"
            className="w-64 max-sm:w-auto"
            actions={<button type="button" aria-label="Close tract details" onClick={() => setSelected(null)} className="rounded p-0.5 text-steel hover:text-ink"><X aria-hidden className="size-3.5" /></button>}
          >
            <p className="text-[0.8125rem] font-medium text-ink">{selected.unit.name}</p>
            <p className="mono text-[0.6875rem] text-steel">GEOID {selected.unit.geoid}</p>
            <dl className="mt-2 space-y-1.5 text-xs">
              <div className="flex justify-between gap-3">
                <dt className="text-steel">Share with potential language-access needs</dt>
                <dd className="mono shrink-0 text-ink">{percent(selected.unit.lepShare) ?? "no data"}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-steel">Other than English or Spanish, counted in this area</dt>
                <dd className="mono shrink-0 text-ink">
                  {selected.unit.lepOtherThanSpanish === null ? "no data" : selected.unit.lepOtherThanSpanish < 100 ? "under 100" : `≈ ${formatCount(selected.unit.lepOtherThanSpanish)}`}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-steel">Part inside the simulated area</dt>
                <dd className="mono shrink-0 text-ink">{selected.unit.fraction === null ? "no data" : `${Math.round(selected.unit.fraction * 100)}%`}</dd>
              </div>
            </dl>
            <p className="mt-2 text-[0.6875rem] leading-4 text-steel">Estimate. People are assumed to be spread evenly inside the {county ? "county" : "tract"}.</p>
          </MapPanel>
        </MapControls>
      ) : null}
    </BaseMap>
  );
}
