import type { Metadata } from "next";
import { ScreenStub } from "@/components/common/ScreenStub";
import { routes } from "@/lib/routes";

export const metadata: Metadata = { title: "Settings" };

/** SCREEN 9 (brief). Show real service status from /api/health (useHealth); mark anything unconfigured as unconfigured. */
export default function SettingsPage() {
  return (
    <ScreenStub
      title="Settings"
      description="Profile, notifications, data sources and connected services."
      working={[
        { href: routes.analytics(), label: "Method, sources and limits", note: "How the checks work, what they miss, and where every number comes from." },
        { href: routes.planned(), label: "Planned features", note: "What is not built yet, listed plainly." },
      ]}
    />
  );
}
