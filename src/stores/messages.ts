"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { Format } from "@/contracts";
import { EMPTY_STUDIO, studioReducer, type StudioAction, type StudioState } from "@/features/studio/logic";
import { EMPTY_REVIEW, reviewReducer, type ReviewAction, type ReviewState } from "@/features/translate/review";

/** One message = one alert, one language, one format. Each has its own draft, gate result, token and review. */
export function messageKey(alertId: string, languageCode: string, format: Format): string {
  return `${alertId}|${languageCode}|${format}`;
}

interface DraftStore {
  /**
   * Drafts by message key, in memory only. Each format keeps its own text, server result and signed
   * token, so switching format never loses a draft and never lets one format's pass stand in for another.
   * Tokens are never written to storage.
   */
  drafts: Record<string, StudioState>;
  dispatch: (key: string, action: StudioAction) => void;
}

export const useDraftStore = create<DraftStore>()((set) => ({
  drafts: {},
  dispatch: (key, action) =>
    set((s) => {
      const prev = s.drafts[key] ?? EMPTY_STUDIO;
      const next = studioReducer(prev, action);
      return next === prev && key in s.drafts ? s : { drafts: { ...s.drafts, [key]: next } };
    }),
}));

interface ReviewStore {
  /** Review state by message key. Kept in this browser (localStorage): there are no accounts and no server record. */
  reviews: Record<string, ReviewState>;
  act: (key: string, action: ReviewAction) => void;
}

export const useReviewStore = create<ReviewStore>()(
  persist(
    (set) => ({
      reviews: {},
      act: (key, action) =>
        set((s) => {
          const prev = s.reviews[key] ?? EMPTY_REVIEW;
          const next = reviewReducer(prev, action);
          return next === prev ? s : { reviews: { ...s.reviews, [key]: next } };
        }),
    }),
    { name: "last-mile-reviews", storage: createJSONStorage(() => localStorage), version: 1 },
  ),
);
