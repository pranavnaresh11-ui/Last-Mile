"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { DataMode } from "@/contracts";
import { DEFAULT_DEMO_ORG_ID } from "@/demo";
import { DEMO_INCIDENT_ID } from "@/lib/routes";

/** The incident pinned in the sidebar. Set by incident pages from the alert they actually loaded. */
export interface CurrentIncident {
  id: string;
  title: string;
  area: string | null;
  dataMode: DataMode;
}

/** Default: the real Hurricane Ida replay, which is always available and always labeled DEMO DATA. */
export const DEFAULT_INCIDENT: CurrentIncident = {
  id: DEMO_INCIDENT_ID,
  title: "Hurricane Ida replay",
  area: "New York City, September 2021",
  dataMode: "demo",
};

interface ShellState {
  sidebarCollapsed: boolean;
  mobileNavOpen: boolean;
  commandOpen: boolean;
  shortcutsOpen: boolean;
  /** SAMPLE organization id (src/demo). */
  orgId: string;
  currentIncident: CurrentIncident;
  /** Ids of notifications the person has marked read (system notices and SAMPLE team notifications). */
  readNotifications: string[];
  /** A page's own label for the last breadcrumb (e.g. the warning's event name instead of its id). */
  crumbOverride: { pathname: string; label: string } | null;
  setCrumbOverride: (crumb: { pathname: string; label: string } | null) => void;
  toggleSidebar: () => void;
  setShortcutsOpen: (open: boolean) => void;
  setMobileNavOpen: (open: boolean) => void;
  setCommandOpen: (open: boolean) => void;
  setOrgId: (id: string) => void;
  setCurrentIncident: (incident: CurrentIncident) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: (ids: string[]) => void;
}

export const useShellStore = create<ShellState>()(
  persist(
    (set) => ({
      sidebarCollapsed: false,
      mobileNavOpen: false,
      commandOpen: false,
      shortcutsOpen: false,
      orgId: DEFAULT_DEMO_ORG_ID,
      currentIncident: DEFAULT_INCIDENT,
      readNotifications: [],
      crumbOverride: null,
      setCrumbOverride: (crumbOverride) => set({ crumbOverride }),
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      setMobileNavOpen: (mobileNavOpen) => set({ mobileNavOpen }),
      setCommandOpen: (commandOpen) => set({ commandOpen }),
      setShortcutsOpen: (shortcutsOpen) => set({ shortcutsOpen }),
      setOrgId: (orgId) => set({ orgId }),
      setCurrentIncident: (currentIncident) => set({ currentIncident }),
      markNotificationRead: (id) =>
        set((s) => (s.readNotifications.includes(id) ? s : { readNotifications: [...s.readNotifications, id] })),
      markAllNotificationsRead: (ids) => set((s) => ({ readNotifications: [...new Set([...s.readNotifications, ...ids])] })),
    }),
    {
      name: "last-mile-shell",
      storage: createJSONStorage(() => localStorage),
      // Only preferences persist. Open/closed overlays never do.
      partialize: (s) => ({
        sidebarCollapsed: s.sidebarCollapsed,
        orgId: s.orgId,
        currentIncident: s.currentIncident,
        readNotifications: s.readNotifications,
      }),
      // Rehydrate after mount (AppShell calls rehydrate) so server and first client render match.
      skipHydration: true,
    },
  ),
);
