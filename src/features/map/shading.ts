import { SEQUENTIAL_RAMP } from "@/components/map/theme";

/** Five-step single-hue ramp (Signal Orange into Obsidian) for tract shading by share of people with potential language-access needs. */
export const LEP_SHARE_BREAKS = [0.05, 0.1, 0.2, 0.3] as const;
export const LEP_SHARE_COLORS = SEQUENTIAL_RAMP;

export function shareBucket(share: number): number {
  let i = 0;
  while (i < LEP_SHARE_BREAKS.length && share >= (LEP_SHARE_BREAKS[i] ?? Infinity)) i += 1;
  return i;
}

export function legendItems(): { color: string; label: string }[] {
  const pct = (n: number) => `${Math.round(n * 100)}%`;
  return LEP_SHARE_COLORS.map((color, i) => {
    const lo = i === 0 ? null : LEP_SHARE_BREAKS[i - 1];
    const hi = i < LEP_SHARE_BREAKS.length ? LEP_SHARE_BREAKS[i] : null;
    const label = lo === null || lo === undefined ? `under ${pct(hi ?? 0)}` : hi === null || hi === undefined ? `${pct(lo)} or more` : `${pct(lo)} to ${pct(hi)}`;
    return { color, label };
  });
}

/** MapLibre "step" expression matching shareBucket. */
export function stepExpression(): unknown[] {
  const expr: unknown[] = ["step", ["coalesce", ["get", "lepShare"], 0], LEP_SHARE_COLORS[0]];
  LEP_SHARE_BREAKS.forEach((b, i) => expr.push(b, LEP_SHARE_COLORS[i + 1]));
  return expr;
}

/** [[west,south],[east,north]] for a Polygon/MultiPolygon. */
export function geometryBounds(geometry: { type: string; coordinates: unknown }): [[number, number], [number, number]] | null {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  const visit = (c: unknown): void => {
    if (Array.isArray(c) && typeof c[0] === "number" && typeof c[1] === "number") {
      w = Math.min(w, c[0]); e = Math.max(e, c[0]); s = Math.min(s, c[1]); n = Math.max(n, c[1]);
    } else if (Array.isArray(c)) c.forEach(visit);
  };
  visit(geometry.coordinates);
  return Number.isFinite(w) ? [[w, s], [e, n]] : null;
}
