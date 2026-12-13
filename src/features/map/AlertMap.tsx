"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { Map as MlMap, NavigationControl, Popup, setWorkerUrl, type StyleSpecification } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import type { FeatureCollection, Geometry } from "@/contracts";
import { formatCount } from "@/components/common/EstimateText";
import { geometryBounds, legendItems, stepExpression } from "./shading";

export const VECTOR_STYLE = "https://tiles.openfreemap.org/styles/liberty";
export const STYLE_TIMEOUT_MS = 5000;
/** Bundlers cannot resolve MapLibre's worker next to the module, so it is served from public/ (copied from the same package version). */
export const WORKER_PATH = "/maplibre/maplibre-gl-worker.mjs";
let workerSet = false;
/** MapLibre needs its worker URL set once per page (shared by every map component). */
export function ensureWorker() {
  if (workerSet) return;
  setWorkerUrl(new URL(WORKER_PATH, window.location.origin).href);
  workerSet = true;
}

/** OpenStreetMap raster fallback (spec 16.6), attribution kept visible. */
export const RASTER_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    osm: {
      type: "raster",
      tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      tileSize: 256,
      attribution: "© OpenStreetMap contributors",
      maxzoom: 19,
    },
  },
  layers: [{ id: "osm", type: "raster", source: "osm" }],
};

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);
}

/** Optional alternative coloring for the units (e.g. the tract uncertainty map). Null = share shading. */
export interface MapOverlay {
  fillColor: unknown[];
  legendTitle: string;
  legend: { color: string; label: string }[];
  /** Extra popup HTML for a clicked unit's properties (must escape its own text). */
  popupExtra?: (p: Record<string, unknown>) => string;
}

function fillFor(overlay: MapOverlay | null): never {
  return (overlay?.fillColor ?? stepExpression()) as never;
}

export interface AlertMapProps {
  polygon: Geometry | null;
  units: FeatureCollection | null;
  overlay?: MapOverlay | null;
}

/**
 * Warning polygon over Census tracts shaded by share of people with potential language-access needs.
 * Decorative for keyboard users: every number here is also in the impact panel (spec 16.6).
 */
export default function AlertMap({ polygon, units, overlay = null }: AlertMapProps) {
  const container = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MlMap | null>(null);
  const dataRef = useRef<AlertMapProps>({ polygon, units });
  const overlayRef = useRef<MapOverlay | null>(overlay);
  const [styleNote, setStyleNote] = useState<string | null>(null);
  useEffect(() => {
    dataRef.current = { polygon, units };
  }, [polygon, units]);

  useEffect(() => {
    if (!container.current) return;
    ensureWorker();
    const bounds = polygon ? geometryBounds(polygon) : null;
    const map = new MlMap({
      container: container.current,
      style: VECTOR_STYLE,
      bounds: bounds ?? undefined,
      fitBoundsOptions: { padding: 24 },
      center: bounds ? undefined : [-98.5, 39.8],
      zoom: bounds ? undefined : 3,
      attributionControl: { compact: false },
    });
    mapRef.current = map;
    map.addControl(new NavigationControl({ showCompass: false }), "top-right");
    // The container can change size after first paint (fonts, grid layout): keep the canvas filling it.
    const ro = new ResizeObserver(() => map.resize());
    ro.observe(container.current);

    let styleLoaded = false;
    const fallback = setTimeout(() => {
      if (!styleLoaded) {
        setStyleNote("Base map: OpenStreetMap tiles (the vector map did not load in time).");
        map.setStyle(RASTER_STYLE);
      }
    }, STYLE_TIMEOUT_MS);

    const addLayers = () => {
      const { polygon: poly, units: fc } = dataRef.current;
      if (fc && !map.getSource("units")) {
        map.addSource("units", { type: "geojson", data: fc as unknown as GeoJSON.FeatureCollection });
        map.addLayer({
          id: "units-fill",
          type: "fill",
          source: "units",
          paint: { "fill-color": fillFor(overlayRef.current), "fill-opacity": ["case", ["==", ["get", "level"], "county"], 0.3, 0.65] },
        });
        map.addLayer({ id: "units-line", type: "line", source: "units", paint: { "line-color": "#0b1220", "line-width": 0.3 } });
        // County-level estimates (outside tract coverage): dashed outline so they read as approximate, not tract data.
        map.addLayer({ id: "units-county-line", type: "line", source: "units", filter: ["==", ["get", "level"], "county"], paint: { "line-color": "#f5a524", "line-width": 1.2, "line-dasharray": [2, 2] } });
      }
      if (poly && !map.getSource("alert")) {
        const feature = { type: "Feature", geometry: poly, properties: {} } as unknown as GeoJSON.Feature;
        map.addSource("alert", { type: "geojson", data: feature });
        map.addLayer({ id: "alert-fill", type: "fill", source: "alert", paint: { "fill-color": "#e5484d", "fill-opacity": 0.1 } });
        map.addLayer({ id: "alert-line", type: "line", source: "alert", paint: { "line-color": "#e5484d", "line-width": 2.5 } });
      }
    };

    map.on("style.load", () => {
      styleLoaded = true;
      addLayers();
    });

    const popup = new Popup({ closeButton: true, maxWidth: "260px" });
    map.on("click", "units-fill", (e) => {
      const f = e.features?.[0];
      if (!f) return;
      const p = f.properties as Record<string, unknown>;
      const name = escapeHtml(String(p.name ?? "Census tract"));
      const other = Number(p.lepOtherThanSpanish ?? 0);
      const share = Number(p.lepShare ?? 0);
      const fraction = Number(p.fraction ?? 0);
      popup
        .setLngLat(e.lngLat)
        .setHTML(
          `<div style="color:#0b1220;font-size:13px;line-height:1.4"><strong>${name}</strong><br/>` +
            `Share with potential language-access needs: ${(share * 100).toFixed(1)}%<br/>` +
            `Estimated people (other than English or Spanish), allocated to the warning: ${other < 100 ? "under 100" : `≈ ${formatCount(other)}`}<br/>` +
            `Inside the warning: ${(fraction * 100).toFixed(0)}% of the tract's area<br/>` +
            (overlayRef.current?.popupExtra?.(p) ?? "") +
            `<em>Estimate; see the panel for ranges.</em></div>`,
        )
        .addTo(map);
    });
    map.on("mouseenter", "units-fill", () => (map.getCanvas().style.cursor = "pointer"));
    map.on("mouseleave", "units-fill", () => (map.getCanvas().style.cursor = ""));

    return () => {
      clearTimeout(fallback);
      ro.disconnect();
      popup.remove();
      map.remove();
      mapRef.current = null;
    };
    // The map is created once per polygon; unit updates are handled below.
  }, [polygon]);

  // Units usually arrive after the polygon: add them when they do.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !units) return;
    const apply = () => {
      const src = map.getSource("units");
      if (src && "setData" in src) (src as unknown as { setData: (d: unknown) => void }).setData(units);
      else if (map.isStyleLoaded()) {
        map.addSource("units", { type: "geojson", data: units as unknown as GeoJSON.FeatureCollection });
        map.addLayer(
          { id: "units-fill", type: "fill", source: "units", paint: { "fill-color": fillFor(overlayRef.current), "fill-opacity": 0.65 } },
          map.getLayer("alert-fill") ? "alert-fill" : undefined,
        );
        map.addLayer(
          { id: "units-line", type: "line", source: "units", paint: { "line-color": "#0b1220", "line-width": 0.3 } },
          map.getLayer("alert-fill") ? "alert-fill" : undefined,
        );
      }
    };
    if (map.isStyleLoaded()) apply();
    else map.once("style.load", apply);
  }, [units]);

  // Switch coloring when the overlay changes (units-fill may not exist yet; addLayers reads overlayRef then).
  useEffect(() => {
    overlayRef.current = overlay;
    const map = mapRef.current;
    if (map?.getLayer("units-fill")) map.setPaintProperty("units-fill", "fill-color", fillFor(overlayRef.current));
  }, [overlay]);

  return (
    <figure className="space-y-2" aria-label="Map of the warning area over Census tracts">
      <div ref={container} className="h-[360px] w-full overflow-hidden rounded-lg border border-border sm:h-[460px]" aria-hidden="true" />
      <figcaption className="space-y-1 text-xs text-muted-foreground">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-3 w-5 border-2 border-[#e5484d] bg-[#e5484d]/10" aria-hidden /> Warning area
          </span>
          <span>{overlay ? overlay.legendTitle : "Share of people with potential language-access needs:"}</span>
          {(overlay ? overlay.legend : legendItems()).map((item) => (
            <span key={item.label} className="inline-flex items-center gap-1">
              <span className="inline-block h-3 w-4 rounded-sm" style={{ background: item.color }} aria-hidden />
              {item.label}
            </span>
          ))}
        </div>
        {styleNote ? <p>{styleNote}</p> : null}
        <p>The map is a visual aid. Every number is also listed in the panel.</p>
      </figcaption>
    </figure>
  );
}
