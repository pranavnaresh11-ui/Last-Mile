import type { Geometry } from "@/contracts";

/** [estimate, margin of error] as stored in data/census/*.geojson */
export type EstMoe = [number, number];

export interface TractProperties {
  geoid: string;
  name: string;
  /** Precomputed with turf.area (square meters). */
  areaM2: number;
  pop5: EstMoe;
  lepAll: EstMoe;
  lep: Record<string, EstMoe>;
  /** B16002 households (A-015). Absent in data built before A-015 or for units with no B16002 row. */
  hh?: { total: EstMoe; limited: EstMoe };
}

export interface TractFeature {
  type: "Feature";
  geometry: Geometry;
  properties: TractProperties;
}

/** Per-language metadata the impact engine needs (from data/census/meta.json). */
export interface LanguageInfo {
  name: string;
  censusLabel: string;
  isGroup: boolean;
  fccTemplateLanguage: boolean;
  splitMethod: "direct" | "county_share_split" | "puma_share_split";
}
