import type { Metadata } from "next";
import { ScreenStub } from "@/components/common/ScreenStub";
import { DEMO_INCIDENT_ID, routes } from "@/lib/routes";

export const metadata: Metadata = { title: "Intelligence Map" };

/** SCREEN 2 (brief): full-viewport map. Build it with <BaseMap>, <GeoJsonLayer> and <MapControls> from src/components/map. */
export default function IntelligenceMapPage() {
  return (
    <ScreenStub
      title="Intelligence Map"
      description="Warning areas over Census tracts: who lives inside a warning, which languages they speak, and where the communication gaps are."
      working={[
        { href: routes.incident(DEMO_INCIDENT_ID, { mode: "demo" }), label: "Hurricane Ida replay map", note: "The real 2021 warning polygon over Census tracts, with estimates and ranges (DEMO DATA: historical replay)." },
        { href: routes.incidents({ mode: "live" }), label: "Live warnings", note: "Active National Weather Service alerts; each opens its own map and impact estimate." },
        { href: routes.prepare(), label: "Preparedness", note: "Draw a simulated area and estimate who lives in it." },
      ]}
    />
  );
}
