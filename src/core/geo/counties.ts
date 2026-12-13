import "server-only";
import { parseAreaDesc, type AreaCounties } from "@/core/gate/counties";
import { loadCounties } from "./loadTracts";

/** County list for an alert's areaDesc plus the other county names in the same states (real data: data/census/counties-us.geojson). */
export function areaCountiesFor(areaDesc: string | null | undefined): AreaCounties | null {
  const counties = parseAreaDesc(areaDesc);
  if (counties.length === 0) return null;
  const states = new Set(counties.map((c) => c.state).filter((s): s is string => !!s));
  const others: string[] = [];
  if (states.size > 0) {
    for (const f of loadCounties()) {
      const m = String(f.properties.name ?? "").match(/^(.*?)\s+(?:County|Parish|Borough|Census Area|city),\s*([A-Z]{2})$/);
      if (m?.[1] && m[2] && states.has(m[2])) others.push(m[1]);
    }
  }
  return { counties, others };
}
