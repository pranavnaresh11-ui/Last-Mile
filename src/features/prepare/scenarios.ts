"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { z } from "zod";
import { HAZARDS, MAX_SAVED_SCENARIOS, SCENARIO_STORAGE_KEY, type HazardKey } from "./config";
import type { Vertex } from "./logic";

const HAZARD_KEYS = HAZARDS.map((h) => h.key) as [HazardKey, ...HazardKey[]];

/** A scenario as saved in this browser. Only what the person entered or drew: no estimates, no check results. */
export const SavedScenarioSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(80),
  hazard: z.enum(HAZARD_KEYS),
  areaName: z.string().max(80),
  until: z.string().max(40),
  vertices: z.array(z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)])).min(3).max(200),
  savedAt: z.string(),
});
export type SavedScenario = z.infer<typeof SavedScenarioSchema>;

export interface ScenarioDraft {
  name: string;
  hazard: HazardKey;
  areaName: string;
  until: string;
  vertices: Vertex[];
}

/** Adds or replaces (same name) a saved scenario, newest first, capped at MAX_SAVED_SCENARIOS. */
export function upsertScenario(list: SavedScenario[], draft: ScenarioDraft, id: string, savedAt: string): SavedScenario[] {
  const next: SavedScenario = { id, savedAt, name: draft.name.trim(), hazard: draft.hazard, areaName: draft.areaName, until: draft.until, vertices: draft.vertices };
  return [next, ...list.filter((s) => s.name !== next.name)].slice(0, MAX_SAVED_SCENARIOS);
}

/** Drops anything in storage that is not a valid saved scenario (older shapes, hand-edited values). */
export function sanitizeScenarios(raw: unknown): SavedScenario[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item) => {
    const parsed = SavedScenarioSchema.safeParse(item);
    return parsed.success ? [parsed.data] : [];
  });
}

interface ScenarioStore {
  scenarios: SavedScenario[];
  save: (draft: ScenarioDraft) => SavedScenario;
  remove: (id: string) => void;
}

const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `s-${Date.now().toString(36)}`);

/**
 * Saved scenarios live in localStorage only: there are no accounts and no server copy, and the screen says so.
 * Rehydrated after mount (PrepareView calls rehydrate) so the server and first client render match.
 */
export const useScenarioStore = create<ScenarioStore>()(
  persist(
    (set, get) => ({
      scenarios: [],
      save: (draft) => {
        const scenarios = upsertScenario(get().scenarios, draft, newId(), new Date().toISOString());
        set({ scenarios });
        return scenarios[0]!;
      },
      remove: (id) => set({ scenarios: get().scenarios.filter((s) => s.id !== id) }),
    }),
    {
      name: SCENARIO_STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ scenarios: s.scenarios }),
      merge: (persisted, current) => ({ ...current, scenarios: sanitizeScenarios((persisted as { scenarios?: unknown } | null)?.scenarios) }),
      skipHydration: true,
    },
  ),
);
