import type { HealthResponse } from "@/contracts";
import { routes } from "@/lib/routes";

export type SystemNoticeIcon = "offline" | "stale" | "unavailable" | "info" | "warning";

export interface SystemNotice {
  id: string;
  title: string;
  body: string;
  href: string;
  icon: SystemNoticeIcon;
}

/**
 * Real notices, derived only from what the server reports right now (/api/health) and the data mode on
 * screen. Nothing here is sample data. An empty list means the server reported nothing to flag.
 */
export function systemNotices(health: HealthResponse | undefined, dataMode: string): SystemNotice[] {
  const out: SystemNotice[] = [];
  if (dataMode === "offline") {
    out.push({ id: "sys-offline", title: "National Weather Service unreachable", body: "No saved copy of the alert feed is available. The Hurricane Ida replay still works.", href: routes.incidents({ mode: "demo" }), icon: "offline" });
  } else if (dataMode === "stale") {
    out.push({ id: "sys-stale", title: "Alert feed is stale", body: "The National Weather Service did not respond. The list shows the last copy received.", href: routes.incidents({ mode: "live" }), icon: "stale" });
  }
  if (!health) return out;
  if (!health.modelChecksAvailable) {
    out.push({ id: "sys-no-model", title: "AI checks cannot run", body: "The server reports that model checks are unavailable (no model API key, or model checks are switched off). Rule checks still run; AI check rows show as could not run. Precomputed replay results still load.", href: routes.settings(), icon: "unavailable" });
  }
  if (!health.liveGenerationEnabled) {
    out.push({ id: "sys-no-generation", title: "Live draft generation is off", body: "The server reports that it cannot generate new drafts right now. Paste your own text to check it, or load the precomputed replay drafts.", href: routes.settings(), icon: "info" });
  }
  if (health.stubs) {
    out.push({ id: "sys-stubs", title: "Server is returning fixtures", body: "Some API routes still answer with fixture data.", href: routes.settings(), icon: "warning" });
  }
  for (const [i, w] of (health.contentWarnings ?? []).entries()) {
    out.push({ id: `sys-content-${i}`, title: "Content file needs attention", body: w, href: routes.settings(), icon: "warning" });
  }
  return out;
}
