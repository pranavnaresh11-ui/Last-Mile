import type { StyleSpecification } from "maplibre-gl";

/**
 * Map colors and basemaps. Everything on a map stays inside the Last Mile palette:
 * crimson for warning areas, a single-hue Signal Orange ramp for Census shading, neutral steel for
 * simulated areas (dashed, never crimson), obsidian for outlines. No blues, purples or teals.
 */
export const MAP_COLORS = {
  obsidian: "#09090b",
  slate: "#121215",
  hairline: "#27272a",
  offWhite: "#fafafa",
  steel: "#a1a1aa",
  crimson: "#ef4444",
  signal: "#f97316",
  hazard: "#f59e0b",
  sage: "#10b981",
} as const;

/** Warning polygon: Emergency Crimson line over a Blood Glow fill (rgba(239,68,68,0.14)). */
export const WARNING_PAINT = {
  fill: { "fill-color": MAP_COLORS.crimson, "fill-opacity": 0.14 },
  line: { "line-color": MAP_COLORS.crimson, "line-width": 2 },
} as const;

/** Simulated (Preparedness) areas: steel, dashed, visibly not a real warning. */
export const SIMULATION_PAINT = {
  fill: { "fill-color": MAP_COLORS.steel, "fill-opacity": 0.12 },
  line: { "line-color": MAP_COLORS.offWhite, "line-width": 1.75, "line-dasharray": [2, 2] },
  point: { "circle-radius": 4.5, "circle-color": MAP_COLORS.offWhite, "circle-stroke-color": MAP_COLORS.obsidian, "circle-stroke-width": 1.5 },
} as const;

/**
 * Five-step sequential ramp for choropleths (share of people with potential language-access needs,
 * population density...). One hue, dark to light: Signal Orange mixed into Obsidian at rising strength.
 */
export const SEQUENTIAL_RAMP = ["#2a1d14", "#5a3013", "#8f4514", "#c95b14", "#f97316"] as const;

export type BasemapId = "dark" | "dark-open" | "streets";

export interface Basemap {
  id: BasemapId;
  label: string;
  /** Style JSON URL (vector). */
  style: string;
  provider: string;
  note: string;
}

/**
 * Basemaps. The default is CARTO Dark Matter: understated, so the warning polygon and Census shading lead.
 * Attribution comes from each style's sources and is always shown by BaseMap (compact control).
 */
export const BASEMAPS: Record<BasemapId, Basemap> = {
  dark: {
    id: "dark",
    label: "Dark",
    style: "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json",
    provider: "CARTO, OpenStreetMap contributors",
    note: "CARTO Dark Matter. Free for non-commercial use with attribution.",
  },
  "dark-open": {
    id: "dark-open",
    label: "Dark (open)",
    style: "https://tiles.openfreemap.org/styles/dark",
    provider: "OpenFreeMap, OpenMapTiles, OpenStreetMap contributors",
    note: "OpenFreeMap Dark. Open tiles with no usage limits.",
  },
  streets: {
    id: "streets",
    label: "Streets",
    style: "https://tiles.openfreemap.org/styles/liberty",
    provider: "OpenFreeMap, OpenMapTiles, OpenStreetMap contributors",
    note: "OpenFreeMap Liberty. A light street map for orientation.",
  },
};

export const DEFAULT_BASEMAP: BasemapId = "dark";

/** How long to wait for a vector style before falling back to raster tiles. */
export const STYLE_TIMEOUT_MS = 5000;

/** OpenStreetMap raster fallback, darkened to sit in the dark theme. Attribution kept visible. */
export const RASTER_FALLBACK_STYLE: StyleSpecification = {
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
  layers: [
    { id: "bg", type: "background", paint: { "background-color": MAP_COLORS.obsidian } },
    { id: "osm", type: "raster", source: "osm", paint: { "raster-saturation": -1, "raster-brightness-max": 0.45, "raster-contrast": 0.1 } },
  ],
};

export const RASTER_FALLBACK_NOTE = "Base map: OpenStreetMap tiles (the vector map did not load in time).";
