import type { Metadata } from "next";
import { ScreenStub } from "@/components/common/ScreenStub";
import { DEMO_INCIDENT_ID, routes } from "@/lib/routes";

export const metadata: Metadata = { title: "Design Studio" };

/** SCREEN 5 (brief): canvas editor on konva + react-konva (see docs/design/ui-decisions.md). Load the canvas with next/dynamic and ssr: false. */
export default function DesignStudioPage() {
  return (
    <ScreenStub
      title="Design Studio"
      description="Lay out a checked message as a flyer, card or social post. A design is tied to one incident, language and exact message version."
      working={[
        { href: routes.translate(DEMO_INCIDENT_ID, { lang: "bn", format: "flyer", mode: "demo" }), label: "Flyer text for the Ida replay", note: "Write or paste flyer text and run the same checks (600-character limit, our choice)." },
        { href: routes.translate(DEMO_INCIDENT_ID, { lang: "bn", format: "wea360", mode: "demo" }), label: "Bengali phone alert draft", note: "Precomputed draft, full verification gate and export (DEMO DATA: historical replay)." },
      ]}
    />
  );
}
