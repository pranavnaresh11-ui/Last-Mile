import { Building2, ChartColumn, FlaskConical, Languages, LayoutDashboard, Map, PenTool, Settings, Siren, type LucideIcon } from "lucide-react";
import type { NavKey } from "@/lib/routes";

/** One line icon per destination, 16px, used by the sidebar, the command menu and page stubs. */
export const NAV_ICONS: Record<NavKey, LucideIcon> = {
  overview: LayoutDashboard,
  map: Map,
  incidents: Siren,
  translate: Languages,
  studio: PenTool,
  prepare: FlaskConical,
  analytics: ChartColumn,
  organization: Building2,
  settings: Settings,
};
