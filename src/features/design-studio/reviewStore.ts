"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { ReviewRecord } from "./link";

/**
 * Human review decisions, keyed by the exact text hash they were given for. Kept in this browser
 * only: there are no accounts and no server record. A decision never carries over to another text
 * version, because a different text has a different hash.
 */
interface ReviewState {
  reviews: Record<string, ReviewRecord>;
  setReview: (record: ReviewRecord) => void;
  clearReview: (textHash: string) => void;
}

export const REVIEW_STORAGE_KEY = "last-mile-design-reviews";

export const useReviewStore = create<ReviewState>()(
  persist(
    (set) => ({
      reviews: {},
      setReview: (record) => set((s) => ({ reviews: { ...s.reviews, [record.textHash]: record } })),
      clearReview: (textHash) =>
        set((s) => {
          const { [textHash]: _gone, ...rest } = s.reviews;
          void _gone;
          return { reviews: rest };
        }),
    }),
    { name: REVIEW_STORAGE_KEY, storage: createJSONStorage(() => localStorage) },
  ),
);
