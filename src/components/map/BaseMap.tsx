"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { AttributionControl, Map as MlMap, setWorkerUrl, type GeoJSONSource, type LayerSpecification, type LngLat, type MapGeoJSONFeature, type MapLayerMouseEvent } from "maplibre-gl";
import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { cn } from "cn";
import { BASEMAPS, DEFAULT_BASEMAP, RASTER_FALLBACK_NOTE, RASTER_FALLBACK_STYLE, STYLE_TIMEOUT_MS, type BasemapId } from "./theme";

/** Bundlers cannot resolve MapLibre's worker next to the module, so it is served from public/ (same package version). */
export const WORKER_PATH = "/maplibre/maplibre-gl-worker.mjs";
let workerSet = false;
/** MapLibre needs its worker URL set once per page (shared by every map on it). */
export function ensureWorker() {
  if (workerSet) return;
  setWorkerUrl(new URL(WORKER_PATH, window.location.origin).href);
  workerSet = true;
}

export type Bounds = [[number, number], [number, number]];

interface MapContextValue {
  map: MlMap;
  /** Bumps every time a style finishes loading: layers re-add themselves, because setStyle wipes them. */
  styleEpoch: number;
}

const MapContext = createContext<MapContextValue | null>(null);

/** The live map inside a <BaseMap>. Throws outside one. */
export function useBaseMap(): MapContextValue {
  const ctx = useContext(MapContext);
  if (!ctx) throw new Error("useBaseMap must be used inside <BaseMap>");
  return ctx;
}

const prefersReducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export interface BaseMapProps {
  basemap?: BasemapId;
  /** Fit the view to these bounds ([[west, south], [east, north]]). Refits when they change. */
  bounds?: Bounds | null;
  center?: [number, number];
  zoom?: number;
  /** Padding in px around fitted bounds. Leave room for floating panels. */
  padding?: number | { top: number; bottom: number; left: number; right: number };
  /** False: no drag, zoom or keyboard handlers (thumbnail maps). */
  interactive?: boolean;
  /** Turn off double-click zoom (drawing tools use the double click). */
  doubleClickZoom?: boolean;
  /** Called once, when the map and its first style are ready. */
  onReady?: (map: MlMap) => void;
  /** Called when the vector style did not load and the raster fallback is shown (or cleared). Show the note near the map. */
  onStyleNote?: (note: string | null) => void;
  /** Layers (<GeoJsonLayer>) and floating controls (<MapControls>, <MapLegend>...) as children. */
  children?: React.ReactNode;
  className?: string;
}

/**
 * The one MapLibre map for the app: dark basemap, worker setup, resize handling, raster fallback and
 * attribution. Give the wrapper a height (className). Compose layers and controls as children:
 *
 *   <BaseMap bounds={geometryBounds(polygon)} className="h-full">
 *     <GeoJsonLayer id="tracts" data={units} layers={[{ id: "fill", type: "fill", paint: {...} }]} onClick={...} />
 *     <GeoJsonLayer id="warning" data={feature} layers={warningLayers()} />
 *     <MapControls position="top-right">...</MapControls>
 *   </BaseMap>
 *
 * The canvas is decorative for assistive tech (aria-hidden): every number on the map must also be in a panel or table.
 */
export function BaseMap({
  basemap = DEFAULT_BASEMAP,
  bounds,
  center,
  zoom,
  padding = 32,
  interactive = true,
  doubleClickZoom = true,
  onReady,
  onStyleNote,
  children,
  className,
}: BaseMapProps) {
  const container = useRef<HTMLDivElement | null>(null);
  const [ctx, setCtx] = useState<MapContextValue | null>(null);
  const callbacks = useRef({ onReady, onStyleNote });
  const initial = useRef({ basemap, bounds, center, zoom, padding, interactive, doubleClickZoom });
  const mapRef = useRef<MlMap | null>(null);
  const appliedBasemap = useRef<BasemapId>(basemap);

  useEffect(() => {
    callbacks.current = { onReady, onStyleNote };
  }, [onReady, onStyleNote]);

  // Create the map once. Later prop changes are applied by the effects below.
  useEffect(() => {
    if (!container.current) return;
    ensureWorker();
    const init = initial.current;
    const map = new MlMap({
      container: container.current,
      style: BASEMAPS[init.basemap].style,
      bounds: init.bounds ?? undefined,
      fitBoundsOptions: { padding: init.padding },
      center: init.bounds ? undefined : (init.center ?? [-98.5, 39.8]),
      zoom: init.bounds ? undefined : (init.zoom ?? 3),
      interactive: init.interactive,
      doubleClickZoom: init.doubleClickZoom,
      attributionControl: false,
    });
    map.addControl(new AttributionControl({ compact: true }), "bottom-right");
    // The drawn map is decorative for assistive tech (every number is repeated in a panel), so hide only the
    // canvas layer and keep the attribution and map buttons reachable. The canvas and container take no focus.
    map.getCanvasContainer().setAttribute("aria-hidden", "true");
    map.getCanvas().tabIndex = -1;
    map.getContainer().tabIndex = -1;
    mapRef.current = map;
    const ro = new ResizeObserver(() => map.resize());
    ro.observe(container.current);

    let ready = false;
    let loadedOnce = false;
    let fallback: ReturnType<typeof setTimeout> | null = setTimeout(() => {
      if (!loadedOnce) {
        callbacks.current.onStyleNote?.(RASTER_FALLBACK_NOTE);
        map.setStyle(RASTER_FALLBACK_STYLE);
      }
    }, STYLE_TIMEOUT_MS);

    map.on("style.load", () => {
      loadedOnce = true;
      if (fallback) {
        clearTimeout(fallback);
        fallback = null;
      }
      setCtx((prev) => ({ map, styleEpoch: (prev?.styleEpoch ?? 0) + 1 }));
      if (!ready) {
        ready = true;
        callbacks.current.onReady?.(map);
      }
    });

    return () => {
      if (fallback) clearTimeout(fallback);
      ro.disconnect();
      mapRef.current = null;
      setCtx(null);
      map.remove();
    };
  }, []);

  // Basemap switch.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || appliedBasemap.current === basemap) return;
    appliedBasemap.current = basemap;
    callbacks.current.onStyleNote?.(null);
    map.setStyle(BASEMAPS[basemap].style);
  }, [basemap]);

  // Refit when the bounds change (new warning selected).
  const boundsKey = bounds ? bounds.flat().join(",") : "";
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !bounds || bounds === initial.current.bounds) return;
    map.fitBounds(bounds, { padding, duration: prefersReducedMotion() ? 0 : 600 });
    // boundsKey stands in for the bounds array so a new array with the same numbers does not refit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boundsKey]);

  return (
    <div data-slot="base-map" className={cn("relative isolate overflow-hidden bg-canvas", className)}>
      {/* Inline position: MapLibre's stylesheet sets .maplibregl-map to position: relative, which would collapse an absolutely sized container. */}
      <div ref={container} style={{ position: "absolute", inset: 0 }} />
      {ctx ? <MapContext.Provider value={ctx}>{children}</MapContext.Provider> : null}
    </div>
  );
}

/** A layer spec without `source`: GeoJsonLayer fills it in. `id` is a suffix, unique within the layer group. */
export type GeoJsonLayerSpec = Omit<Extract<LayerSpecification, { type: "fill" | "line" | "circle" | "symbol" | "fill-extrusion" | "heatmap" }>, "source">;

export interface GeoJsonLayerProps {
  /** Source id; layer ids become `${id}-${spec.id}`. */
  id: string;
  data: GeoJSON.FeatureCollection | GeoJSON.Feature | GeoJSON.Geometry | null;
  layers: GeoJsonLayerSpec[];
  /** Insert below this existing layer id (e.g. keep tracts under the warning outline). */
  beforeId?: string;
  visible?: boolean;
  /** Property to use as feature id, needed for hover/selected feature-state styling. */
  promoteId?: string;
  onClick?: (feature: MapGeoJSONFeature, lngLat: LngLat) => void;
  /** Called with null when the pointer leaves the layer. */
  onHover?: (feature: MapGeoJSONFeature | null, lngLat: LngLat | null) => void;
}

const EMPTY_FC: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

/**
 * One GeoJSON source and its style layers, as a component. It re-adds itself after a basemap switch,
 * updates data in place, toggles visibility without re-creating, and removes itself on unmount.
 * Render order = draw order: later siblings draw on top.
 */
export function GeoJsonLayer({ id, data, layers, beforeId, visible = true, promoteId, onClick, onHover }: GeoJsonLayerProps) {
  const { map, styleEpoch } = useBaseMap();
  const handlers = useRef({ onClick, onHover });
  const dataRef = useRef(data);
  const visibleRef = useRef(visible);
  const layersKey = useMemo(() => JSON.stringify(layers), [layers]);
  const interactive = Boolean(onClick || onHover);

  useEffect(() => {
    handlers.current = { onClick, onHover };
    dataRef.current = data;
    visibleRef.current = visible;
  }, [onClick, onHover, data, visible]);

  // Add the source and layers (again after each style load); remove them on unmount or when the specs change.
  useEffect(() => {
    const specs = JSON.parse(layersKey) as GeoJsonLayerSpec[];
    const layerIds = specs.map((s) => `${id}-${s.id}`);
    if (!map.getSource(id)) map.addSource(id, { type: "geojson", data: dataRef.current ?? EMPTY_FC, promoteId });
    const before = beforeId && map.getLayer(beforeId) ? beforeId : undefined;
    specs.forEach((spec, i) => {
      const layerId = layerIds[i] as string;
      if (map.getLayer(layerId)) return;
      const layout = { ...(spec.layout ?? {}), visibility: visibleRef.current ? "visible" : "none" };
      map.addLayer({ ...spec, id: layerId, source: id, layout } as LayerSpecification, before);
    });

    const click = (e: MapLayerMouseEvent) => {
      const f = e.features?.[0];
      if (f) handlers.current.onClick?.(f, e.lngLat);
    };
    const move = (e: MapLayerMouseEvent) => {
      const f = e.features?.[0];
      if (f) handlers.current.onHover?.(f, e.lngLat);
    };
    const enter = () => {
      map.getCanvas().style.cursor = "pointer";
    };
    const leave = () => {
      map.getCanvas().style.cursor = "";
      handlers.current.onHover?.(null, null);
    };
    if (interactive) {
      for (const layerId of layerIds) {
        map.on("click", layerId, click);
        map.on("mousemove", layerId, move);
        map.on("mouseenter", layerId, enter);
        map.on("mouseleave", layerId, leave);
      }
    }
    return () => {
      // The map may already be removed (page change): then there is nothing to clean up.
      try {
        if (interactive) {
          for (const layerId of layerIds) {
            map.off("click", layerId, click);
            map.off("mousemove", layerId, move);
            map.off("mouseenter", layerId, enter);
            map.off("mouseleave", layerId, leave);
          }
        }
        for (const layerId of layerIds) if (map.getLayer(layerId)) map.removeLayer(layerId);
        if (map.getSource(id)) map.removeSource(id);
      } catch {
        /* map already destroyed */
      }
    };
  }, [map, styleEpoch, id, layersKey, beforeId, promoteId, interactive]);

  useEffect(() => {
    const src = map.getSource(id) as GeoJSONSource | undefined;
    src?.setData(data ?? EMPTY_FC);
  }, [map, styleEpoch, id, data]);

  useEffect(() => {
    const specs = JSON.parse(layersKey) as GeoJsonLayerSpec[];
    for (const s of specs) {
      const layerId = `${id}-${s.id}`;
      if (map.getLayer(layerId)) map.setLayoutProperty(layerId, "visibility", visible ? "visible" : "none");
    }
  }, [map, styleEpoch, id, layersKey, visible]);

  return null;
}
