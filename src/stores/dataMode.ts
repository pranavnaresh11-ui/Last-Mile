"use client";

import { create } from "zustand";
import type { DataMode } from "@/contracts";

/**
 * The data mode shown in the persistent top-bar badge (BUILD_SPEC 16.7).
 * Pages set it from the data they actually loaded (e.g. an alert's dataMode),
 * so the badge always reflects what is on screen, never a guess.
 */
interface DataModeState {
  mode: DataMode;
  /** For STALE DATA: when the data was fetched (ISO), to show its age. */
  fetchedAt: string | null;
  setMode: (mode: DataMode, fetchedAt?: string | null) => void;
}

const defaultMode: DataMode = process.env.NEXT_PUBLIC_DEFAULT_MODE === "live" ? "live" : "demo";

export const useDataModeStore = create<DataModeState>((set) => ({
  mode: defaultMode,
  fetchedAt: null,
  setMode: (mode, fetchedAt = null) => set({ mode, fetchedAt }),
}));
