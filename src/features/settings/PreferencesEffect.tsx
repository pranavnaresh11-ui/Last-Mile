"use client";

import { useEffect } from "react";
import { usePreferencesStore } from "@/stores/preferences";

/**
 * Loads the saved preferences after mount and applies the appearance ones to <html>:
 * data-text-size and data-motion, which globals.css turns into a larger root size and switched-off motion.
 * Mounted once in the app layout, so a preference set on Settings holds on every screen.
 */
export function PreferencesEffect() {
  const textSize = usePreferencesStore((s) => s.textSize);
  const motion = usePreferencesStore((s) => s.motion);

  useEffect(() => {
    void usePreferencesStore.persist.rehydrate();
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.textSize = textSize;
    root.dataset.motion = motion;
  }, [textSize, motion]);

  return null;
}
