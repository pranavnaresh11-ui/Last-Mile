"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Layers } from "lucide-react";
import type { FeatureCollection, Geometry } from "@/contracts";
import { BaseMap, GeoJsonLayer, useBaseMap, type GeoJsonLayerSpec } from "@/components/map/BaseMap";
import { MapControlButton, MapControlGroup, MapControls, MapFullscreenButton, MapLayerList, MapLegend, MapPanel, MapZoomControls } from "@/components/map/MapControls";
import { MAP_COLORS, WARNING_PAINT } from "@/components/map/theme";
import { LEP_SHARE_COLORS, geometryBounds, stepExpression } from "@/features/map/shading";

const HATCH_IMAGE = "lm-county-hatch";

/** Diagonal hatch for areas that only have a county-level estimate, so they never read as tract-level data. */
function HatchPattern() {
  const { map, styleEpoch } = useBaseMap();
  useEffect(() => {
    if (map.hasImage(HATCH_IMAGE)) return;
    const size = 16;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const c = canvas.getContext("2d");
    if (!c) return;
    c.strokeStyle = MAP_COLORS.steel;
    c.globalAlpha = 0.75;
    c.lineWidth = 2;
    for (const offset of [-size, 0, size]) {
      c.beginPath();
      c.moveTo(offset, size);
      c.lineTo(offset + size, 0);
      c.stroke();
    }
    map.addImage(HATCH_IMAGE, c.getImageData(0, 0, size, size), { pixelRatio: 2 });
  }, [map, styleEpoch]);
  return null;
}

const TRACT_LAYERS: GeoJsonLayerSpec[] = [
  { id: "fill", type: "fill", paint: { "fill-color": stepExpression() as never, "fill-opacity": 0.72 } },
  { id: "line", type: "line", paint: { "line-color": MAP_COLORS.obsidian, "line-width": 0.4 } },
];
const COUNTY_LAYERS: GeoJsonLayerSpec[] = [
  { id: "fill", type: "fill", paint: { "fill-color": stepExpression() as never, "fill-opacity": 0.35 } },
  { id: "hatch", type: "fill", paint: { "fill-pattern": HATCH_IMAGE } },
  { id: "line", type: "line", paint: { "line-color": MAP_COLORS.steel, "line-width": 1, "line-dasharray": [2, 2] } },
];
const WARNING_LAYERS: GeoJsonLayerSpec[] = [
  { id: "fill", type: "fill", paint: WARNING_PAINT.fill },
  { id: "casing", type: "line", paint: { "line-color": MAP_COLORS.obsidian, "line-width": 5, "line-opacity": 0.7 } },
  { id: "line", type: "line", paint: { "line-color": MAP_COLORS.crimson, "line-width": 2.25 } },
];
const SELECTED_LAYERS: GeoJsonLayerSpec[] = [
  { id: "casing", type: "line", paint: { "line-color": MAP_COLORS.obsidian, "line-width": 5 } },
  { id: "line", type: "line", paint: { "line-color": MAP_COLORS.offWhite, "line-width": 2 } },
];

const LAYER_OPTIONS = [
  { id: "warning", label: "Warning area", hint: "National Weather Service polygon" },
  { id: "shading", label: "Language-access need", hint: "Share of people 5+, by Census area" },
];

/** Tract features have an 11-digit GEOID; county-level fallbacks have 5. */
export const isCountyUnit = (geoid: unknown) => typeof geoid === "string" && geoid.length <= 5;

export interface IncidentMapProps {
  polygon: Geometry;
  units: FeatureCollection | null;
  selectedGeoid: string | null;
  onSelect: (geoid: string | null) => void;
}

/**
 * The warning polygon over Census areas shaded by share of people with potential language-access needs.
 * A visual aid: every number on it is also in the table and the panel beside it.
 */
export default function IncidentMap({ polygon, units, selectedGeoid, onSelect }: IncidentMapProps) {
  const wrapper = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState<ReadonlySet<string>>(() => new Set(["warning", "shading"]));
  const [layersOpen, setLayersOpen] = useState(false);
  const [styleNote, setStyleNote] = useState<string | null>(null);
  const bounds = useMemo(() => geometryBounds(polygon), [polygon]);
  const warning = useMemo(() => ({ type: "Feature", geometry: polygon, properties: {} }) as unknown as GeoJSON.Feature, [polygon]);
  const { tracts, counties } = useMemo(() => {
    const features = units?.features ?? [];
    const fc = (fs: typeof features) => ({ type: "FeatureCollection", features: fs }) as unknown as GeoJSON.FeatureCollection;
    return { tracts: fc(features.filter((f) => !isCountyUnit(f.properties.geoid))), counties: fc(features.filter((f) => isCountyUnit(f.properties.geoid))) };
  }, [units]);
  const hasCounties = counties.features.length > 0;
  const selected = useMemo(() => {
    const f = selectedGeoid ? units?.features.find((x) => x.properties.geoid === selectedGeoid) : null;
    return f ? (f as unknown as GeoJSON.Feature) : null;
  }, [units, selectedGeoid]);
  const selectedBounds = useMemo(() => (selected ? geometryBounds(selected.geometry as { type: string; coordinates: unknown }) : null), [selected]);

  const pick = (f: { properties: Record<string, unknown> | null }) => onSelect(typeof f.properties?.geoid === "string" ? f.properties.geoid : null);

  return (
    <div ref={wrapper} className="relative h-[420px] overflow-hidden rounded-xl border border-hairline bg-canvas sm:h-[560px]">
      <BaseMap bounds={bounds} padding={36} onStyleNote={setStyleNote} className="absolute inset-0">
        <HatchPattern />
        <GeoJsonLayer id="ic-tracts" data={tracts} layers={TRACT_LAYERS} visible={visible.has("shading")} onClick={pick} />
        <GeoJsonLayer id="ic-counties" data={counties} layers={COUNTY_LAYERS} visible={visible.has("shading")} onClick={pick} />
        <GeoJsonLayer id="ic-warning" data={warning} layers={WARNING_LAYERS} visible={visible.has("warning")} />
        <GeoJsonLayer id="ic-selected" data={selected} layers={SELECTED_LAYERS} />
        <FitTo bounds={selectedBounds} />

        <MapControls position="top-right">
          <MapZoomControls locateBounds={bounds} locateLabel="Fit the warning area" />
          <MapFullscreenButton target={() => wrapper.current} />
        </MapControls>
        <MapControls position="top-left">
          <MapControlGroup label="Layers">
            <MapControlButton label={layersOpen ? "Hide layers" : "Show layers"} active={layersOpen} onClick={() => setLayersOpen((v) => !v)} tooltipSide="right">
              <Layers aria-hidden />
            </MapControlButton>
          </MapControlGroup>
          {layersOpen ? (
            <MapPanel title="Layers" as="h3" className="w-56">
              <MapLayerList layers={LAYER_OPTIONS} visible={visible} onToggle={(id, on) => setVisible((s) => { const next = new Set(s); if (on) next.add(id); else next.delete(id); return next; })} />
            </MapPanel>
          ) : null}
        </MapControls>
        <MapControls position="bottom-left">
          <MapLegend
            title="Share with potential language-access needs"
            ramp={{ colors: LEP_SHARE_COLORS, labels: ["<5%", "5", "10", "20", "30%+"] }}
            swatches={[{ label: "Warning area", color: MAP_COLORS.crimson, kind: "line" }]}
            note={
              <>
                {hasCounties ? (
                  <span className="mb-1 flex items-center gap-2">
                    <span aria-hidden className="inline-block h-2.5 w-4 shrink-0 rounded-[2px] border border-dashed border-steel" style={{ background: `repeating-linear-gradient(135deg, ${MAP_COLORS.steel} 0 1.5px, transparent 1.5px 4px)` }} />
                    County estimate (hatched)
                  </span>
                ) : null}
                <span>Census ACS estimate, brighter is higher.</span>
                {styleNote ? <span className="mt-1 block">{styleNote}</span> : null}
              </>
            }
          />
        </MapControls>
      </BaseMap>
    </div>
  );
}

/** Eases the map to the selected Census area when it changes (from the table or a click). */
function FitTo({ bounds }: { bounds: [[number, number], [number, number]] | null }) {
  const { map } = useBaseMap();
  const key = bounds ? bounds.flat().join(",") : "";
  useEffect(() => {
    if (!bounds) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    map.fitBounds(bounds, { padding: 140, maxZoom: 13.5, duration: reduce ? 0 : 500 });
    // key stands in for the bounds array
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, key]);
  return null;
}
