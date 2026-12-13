"use client";

import type { Map as MlMap } from "maplibre-gl";
import { useMemo, useState } from "react";
import type { FeatureCollection, Geometry } from "@/contracts";
import { BaseMap, GeoJsonLayer, type GeoJsonLayerSpec } from "@/components/map/BaseMap";
import { MAP_COLORS, WARNING_PAINT } from "@/components/map/theme";
import { geometryBounds, stepExpression } from "@/features/map/shading";

const HATCH = "lm-county-hatch";

/** Diagonal hatch for county-level estimates, drawn once and registered with the map. */
function addHatch(map: MlMap) {
  if (map.hasImage(HATCH)) return;
  const size = 8;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.strokeStyle = MAP_COLORS.offWhite;
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const o of [-size, 0, size]) {
    ctx.moveTo(o, size);
    ctx.lineTo(o + size, 0);
  }
  ctx.stroke();
  map.addImage(HATCH, ctx.getImageData(0, 0, size, size));
}

const TRACT_LAYERS: GeoJsonLayerSpec[] = [
  { id: "fill", type: "fill", paint: { "fill-color": stepExpression() as never, "fill-opacity": 0.78 } },
  { id: "line", type: "line", paint: { "line-color": MAP_COLORS.obsidian, "line-width": 0.3, "line-opacity": 0.6 } },
];

const COUNTY_LAYERS: GeoJsonLayerSpec[] = [
  { id: "fill", type: "fill", paint: { "fill-color": stepExpression() as never, "fill-opacity": 0.45 } },
  { id: "hatch", type: "fill", paint: { "fill-pattern": HATCH } },
  { id: "line", type: "line", paint: { "line-color": MAP_COLORS.steel, "line-width": 1, "line-dasharray": [2, 2] } },
];

const WARNING_LAYERS: GeoJsonLayerSpec[] = [
  { id: "fill", type: "fill", paint: { ...WARNING_PAINT.fill, "fill-opacity": 0.08 } },
  { id: "casing", type: "line", paint: { "line-color": MAP_COLORS.obsidian, "line-width": 5, "line-opacity": 0.75 } },
  { id: "line", type: "line", paint: { "line-color": MAP_COLORS.crimson, "line-width": 2 } },
];

/** A Census tract id has 11 digits; a 5-digit id is a whole county, used where tract data is not loaded. */
const isCounty = (geoid: unknown) => String(geoid ?? "").length <= 5;

export function splitUnits(units: FeatureCollection | null): { tracts: FeatureCollection | null; counties: FeatureCollection | null } {
  if (!units) return { tracts: null, counties: null };
  const counties = units.features.filter((f) => isCounty(f.properties.geoid));
  if (counties.length === 0) return { tracts: units, counties: null };
  return {
    tracts: { type: "FeatureCollection", features: units.features.filter((f) => !isCounty(f.properties.geoid)) },
    counties: { type: "FeatureCollection", features: counties },
  };
}

export interface OverviewMapProps {
  polygon: Geometry;
  units: FeatureCollection | null;
  className?: string;
  /** Told when the vector basemap did not load and raster tiles are shown instead. */
  onStyleNote?: (note: string | null) => void;
}

/**
 * The geographic overview: the warning area over Census units shaded by the share of people with
 * potential language-access needs. A still picture (no pan or zoom): the full map is one click away.
 * Decorative for assistive technology; every number it encodes is in the panels next to it.
 */
export default function OverviewMap({ polygon, units, className, onStyleNote }: OverviewMapProps) {
  const bounds = useMemo(() => geometryBounds(polygon), [polygon]);
  const warning = useMemo(() => ({ type: "Feature", geometry: polygon, properties: {} }) as unknown as GeoJSON.Feature, [polygon]);
  const { tracts, counties } = useMemo(() => splitUnits(units), [units]);
  const [ready, setReady] = useState(false);

  return (
    <BaseMap
      bounds={bounds}
      padding={{ top: 28, bottom: 44, left: 28, right: 28 }}
      interactive={false}
      className={className}
      onStyleNote={onStyleNote}
      onReady={(map) => {
        addHatch(map);
        setReady(true);
      }}
    >
      {ready ? (
        <>
          <GeoJsonLayer id="ov-tracts" data={tracts as unknown as GeoJSON.FeatureCollection | null} layers={TRACT_LAYERS} />
          <GeoJsonLayer id="ov-counties" data={counties as unknown as GeoJSON.FeatureCollection | null} layers={COUNTY_LAYERS} />
          <GeoJsonLayer id="ov-warning" data={warning} layers={WARNING_LAYERS} />
        </>
      ) : null}
    </BaseMap>
  );
}
