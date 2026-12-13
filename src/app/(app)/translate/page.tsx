import type { Metadata } from "next";
import { ScreenStub } from "@/components/common/ScreenStub";
import { DEMO_INCIDENT_ID, routes } from "@/lib/routes";

export const metadata: Metadata = { title: "Translation & Verification" };

/**
 * Index of SCREEN 4 (brief): pick an incident and language. The workspace itself is /translate/[id]
 * (?lang=&format=&mode=), which already runs the real compose, verify and export routes.
 */
export default function TranslateIndexPage() {
  return (
    <ScreenStub
      title="Translation & Verification"
      description="Draft a message in another language, run the independent checks, and prepare an approved draft for a human alert originator."
      working={[
        { href: routes.translate(DEMO_INCIDENT_ID, { lang: "bn", format: "wea360", mode: "demo" }), label: "Bengali · Phone alert 360 · Hurricane Ida replay", note: "Precomputed draft with stored results from real model runs (DEMO DATA: historical replay)." },
        { href: routes.translate(DEMO_INCIDENT_ID, { lang: "vi", format: "wea360", mode: "demo" }), label: "Vietnamese · Phone alert 360 · Hurricane Ida replay", note: "Precomputed draft, shown exactly as measured (DEMO DATA: historical replay)." },
        { href: routes.incidents({ mode: "live" }), label: "Start from a live warning", note: "Open an active alert, then choose a language from its table." },
        { href: routes.breakIt(), label: "Break it", note: "Paste a translation, plant an error and see what the checks catch." },
      ]}
    />
  );
}
