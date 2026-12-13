"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { Map as MlMap, NavigationControl, type GeoJSONSource } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import { ensureWorker, RASTER_STYLE, STYLE_TIMEOUT_MS, VECTOR_STYLE } from "@/features/map/AlertMap";
import { START_VIEW } from "./config";
import type { Vertex } from "./logic";

export interface DrawMapProps {
  vertices: Vertex[];
  closed: boolean;
  onAdd: (v: Vertex) => void;
  onClose: () => void;
}

function drawingData(vertices: Vertex[], closed: boolean): GeoJSON.FeatureCollection {
  const features: GeoJSON.Feature[] = vertices.map((v) => ({ type: "Feature", geometry: { type: "Point", coordinates: v }, properties: {} }));
  if (vertices.length >= 2) {
    const line = closed && vertices.length >= 3 ? [...vertices, vertices[0]!] : vertices;
    features.push({ type: "Feature", geometry: { type: "LineString", coordinates: line }, properties: {} });
  }
  if (closed && vertices.length >= 3) {
    features.push({ type: "Feature", geometry: { type: "Polygon", coordinates: [[...vertices, vertices[0]!]] }, properties: {} });
  }
  return { type: "FeatureCollection", features };
}

/**
 * Click-to-add drawing (spec 16.10: custom code, no draw library). Click adds a point; double-click closes
 * the shape (the page also has "Close shape" and "Clear" buttons, and a sample area for keyboard users).
 */
export default function DrawMap({ vertices, closed, onAdd, onClose }: DrawMapProps) {
  const container = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MlMap | null>(null);
  const handlers = useRef({ onAdd, onClose, closed });
  const dataRef = useRef(drawingData(vertices, closed));
  const [styleNote, setStyleNote] = useState<string | null>(null);

  useEffect(() => {
    handlers.current = { onAdd, onClose, closed };
  }, [onAdd, onClose, closed]);

  useEffect(() => {
    if (!container.current) return;
    ensureWorker();
    const map = new MlMap({
      container: container.current,
      style: VECTOR_STYLE,
      center: START_VIEW.center,
      zoom: START_VIEW.zoom,
      doubleClickZoom: false,
      attributionControl: { compact: false },
    });
    mapRef.current = map;
    map.addControl(new NavigationControl({ showCompass: false }), "top-right");
    const ro = new ResizeObserver(() => map.resize());
    ro.observe(container.current);

    let styleLoaded = false;
    const fallback = setTimeout(() => {
      if (!styleLoaded) {
        setStyleNote("Base map: OpenStreetMap tiles (the vector map did not load in time).");
        map.setStyle(RASTER_STYLE);
      }
    }, STYLE_TIMEOUT_MS);

    map.on("style.load", () => {
      styleLoaded = true;
      if (map.getSource("draw")) return;
      map.addSource("draw", { type: "geojson", data: dataRef.current });
      map.addLayer({ id: "draw-fill", type: "fill", source: "draw", filter: ["==", "$type", "Polygon"], paint: { "fill-color": "#a78bfa", "fill-opacity": 0.15 } });
      map.addLayer({ id: "draw-line", type: "line", source: "draw", filter: ["==", "$type", "LineString"], paint: { "line-color": "#a78bfa", "line-width": 2.5 } });
      map.addLayer({
        id: "draw-points",
        type: "circle",
        source: "draw",
        filter: ["==", "$type", "Point"],
        paint: { "circle-radius": 5, "circle-color": "#a78bfa", "circle-stroke-color": "#0b1220", "circle-stroke-width": 1.5 },
      });
    });

    map.on("click", (e) => {
      if (handlers.current.closed) return;
      handlers.current.onAdd([Number(e.lngLat.lng.toFixed(6)), Number(e.lngLat.lat.toFixed(6))]);
    });
    map.on("dblclick", (e) => {
      e.preventDefault();
      if (!handlers.current.closed) handlers.current.onClose();
    });
    map.getCanvas().style.cursor = "crosshair";

    return () => {
      clearTimeout(fallback);
      ro.disconnect();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    dataRef.current = drawingData(vertices, closed);
    const src = mapRef.current?.getSource("draw") as GeoJSONSource | undefined;
    src?.setData(dataRef.current);
    if (mapRef.current) mapRef.current.getCanvas().style.cursor = closed ? "" : "crosshair";
  }, [vertices, closed]);

  return (
    <figure className="space-y-2" aria-label="Map for drawing a simulation area">
      <div ref={container} className="h-[340px] w-full overflow-hidden rounded-lg border border-lm-simulation/50 sm:h-[440px]" aria-hidden="true" />
      <figcaption className="space-y-1 text-xs text-muted-foreground">
        <p>Click to add corners. Double-click or press &ldquo;Close shape&rdquo; to finish. Census tract data in this build covers New York State; outside NY we use county estimates.</p>
        {styleNote ? <p>{styleNote}</p> : null}
      </figcaption>
    </figure>
  );
}
