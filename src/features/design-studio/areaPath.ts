/**
 * Turns the warning's real polygon (GeoJSON, from /api/alerts/[id]) into SVG path data so a design can
 * show the actual warning area. Pure. A simple equirectangular projection scaled by cos(latitude) is
 * enough for an outline the size of a county; it is a picture of the area, not a map to navigate by.
 */
export interface AreaPath {
  d: string;
  viewWidth: number;
  viewHeight: number;
}

type Ring = number[][];

function ringsOf(geometry: { type: string; coordinates: unknown } | null | undefined): Ring[] {
  if (!geometry) return [];
  if (geometry.type === "Polygon") return geometry.coordinates as Ring[];
  if (geometry.type === "MultiPolygon") return (geometry.coordinates as Ring[][]).flat();
  return [];
}

export function geometryToPath(geometry: { type: string; coordinates: unknown } | null | undefined, size = 400): AreaPath | null {
  const rings = ringsOf(geometry).filter((r) => Array.isArray(r) && r.length >= 3);
  const pts = rings.flat().filter((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]));
  if (pts.length < 3) return null;
  const lons = pts.map((p) => p[0] as number);
  const lats = pts.map((p) => p[1] as number);
  const minLon = Math.min(...lons);
  const maxLon = Math.max(...lons);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const k = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180);
  const w = Math.max((maxLon - minLon) * k, 1e-9);
  const h = Math.max(maxLat - minLat, 1e-9);
  const scale = size / Math.max(w, h);
  const viewWidth = Math.max(1, Math.round(w * scale));
  const viewHeight = Math.max(1, Math.round(h * scale));
  const f = (n: number) => String(Math.round(n * 10) / 10);
  const d = rings
    .map((ring) => {
      const body = ring
        .map((p, i) => `${i === 0 ? "M" : "L"}${f(((p[0] as number) - minLon) * k * scale)} ${f((maxLat - (p[1] as number)) * scale)}`)
        .join("");
      return `${body}Z`;
    })
    .join("");
  return { d, viewWidth, viewHeight };
}
