"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { Format } from "@/contracts";
import type { DemoNotificationKind } from "@/demo";

/**
 * Personal preferences set on the Settings screen. They live in this browser only (localStorage):
 * this build has no accounts, so nothing here is sent to the server.
 *
 * Every preference has a real effect:
 *   textSize, motion          -> applied to <html> by PreferencesEffect (src/features/settings)
 *   teamNotifications         -> filters the sample "Team" list in the notification center
 *   preferredLanguages        -> listed first in command search and in language pickers
 *   defaultFormat             -> the format a new review assignment and the workspace shortcut start on
 */
export type TextSize = "default" | "large";
export type MotionPreference = "system" | "reduce";

export const PREFERENCES_STORAGE_KEY = "last-mile-preferences";

export interface PreferenceValues {
  textSize: TextSize;
  motion: MotionPreference;
  /** Which kinds of SAMPLE team notification are listed. System notices are real and cannot be muted. */
  teamNotifications: Record<DemoNotificationKind, boolean>;
  preferredLanguages: string[];
  defaultFormat: Format;
}

export const DEFAULT_PREFERENCES: PreferenceValues = {
  textSize: "default",
  motion: "system",
  teamNotifications: { review_requested: true, warning_update: true, mention: true },
  preferredLanguages: [],
  defaultFormat: "wea360",
};

interface PreferencesState extends PreferenceValues {
  /** False until the saved values have been read after mount. */
  hydrated: boolean;
  setTextSize: (textSize: TextSize) => void;
  setMotion: (motion: MotionPreference) => void;
  setTeamNotification: (kind: DemoNotificationKind, on: boolean) => void;
  togglePreferredLanguage: (code: string) => void;
  setDefaultFormat: (format: Format) => void;
  /** Replace every value (settings import) or restore the defaults. */
  replace: (values: PreferenceValues) => void;
  reset: () => void;
}

export const usePreferencesStore = create<PreferencesState>()(
  persist(
    (set) => ({
      ...DEFAULT_PREFERENCES,
      hydrated: false,
      setTextSize: (textSize) => set({ textSize }),
      setMotion: (motion) => set({ motion }),
      setTeamNotification: (kind, on) => set((s) => ({ teamNotifications: { ...s.teamNotifications, [kind]: on } })),
      togglePreferredLanguage: (code) =>
        set((s) => ({ preferredLanguages: s.preferredLanguages.includes(code) ? s.preferredLanguages.filter((c) => c !== code) : [...s.preferredLanguages, code] })),
      setDefaultFormat: (defaultFormat) => set({ defaultFormat }),
      replace: (values) => set({ ...values }),
      reset: () => set({ ...DEFAULT_PREFERENCES }),
    }),
    {
      name: PREFERENCES_STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      partialize: ({ textSize, motion, teamNotifications, preferredLanguages, defaultFormat }) => ({ textSize, motion, teamNotifications, preferredLanguages, defaultFormat }),
      // Rehydrated after mount by PreferencesEffect so server and first client render match.
      skipHydration: true,
      onRehydrateStorage: () => () => usePreferencesStore.setState({ hydrated: true }),
    },
  ),
);

/** Preferred languages first (in the order they were chosen), the rest in their original order. */
export function orderByPreference<T extends { code: string }>(languages: T[], preferred: string[]): T[] {
  if (preferred.length === 0) return languages;
  const rank = (code: string) => {
    const i = preferred.indexOf(code);
    return i === -1 ? preferred.length : i;
  };
  return languages.map((l, i) => ({ l, i })).sort((a, b) => rank(a.l.code) - rank(b.l.code) || a.i - b.i).map((x) => x.l);
}
