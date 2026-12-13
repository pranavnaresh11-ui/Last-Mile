import type { Metadata } from "next";
import { ScreenStub } from "@/components/common/ScreenStub";
import { routes } from "@/lib/routes";

export const metadata: Metadata = { title: "Organization" };

/** SCREEN 8 (brief). People, roles and review assignments are SAMPLE data from src/demo: label them DEMO DATA. */
export default function OrganizationPage() {
  return (
    <ScreenStub
      title="Organization"
      description="Team members, roles and permissions, review assignments and audit history."
      working={[
        { href: routes.incidents(), label: "Incident Command", note: "Live warnings and the Hurricane Ida replay." },
        { href: routes.analytics(), label: "Analytics & Testing", note: "Measured results of the checks, including misses." },
      ]}
    />
  );
}
