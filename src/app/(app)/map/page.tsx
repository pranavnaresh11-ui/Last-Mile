import type { Metadata } from "next";
import { resolveMode } from "@/features/alert/labels";
import { IntelligenceMapView } from "@/features/intelmap/IntelligenceMapView";

export const metadata: Metadata = { title: "Intelligence Map" };
export const dynamic = "force-dynamic";

/**
 * SCREEN 2 (brief): the full-viewport Intelligence Map.
 * /map                      the Hurricane Ida replay (DEMO DATA)
 * /map?mode=live            active NWS warning polygons
 * /map?incident=<id>&mode=  a specific warning
 */
export default async function IntelligenceMapPage({ searchParams }: { searchParams: Promise<{ incident?: string; mode?: string }> }) {
  const { incident, mode } = await searchParams;
  const id = typeof incident === "string" && incident.trim() ? incident : null;
  return <IntelligenceMapView incident={id} mode={id ? resolveMode(id, mode) : mode === "live" ? "live" : "demo"} />;
}
