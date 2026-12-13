"use client";

import { useCallback } from "react";
import { parseJson, useBrowserValue } from "./browserStore";
import { MEMORY_KEY, parseStoredMemory, type MemoryEntry } from "./logic";

const EMPTY: MemoryEntry[] = [];
const parse = (raw: string | null) => {
  const list = parseStoredMemory(parseJson(raw));
  return list.length ? list : EMPTY;
};

/** Translation memory entries stored in this browser, and a setter that returns false if storage refused. */
export function useTranslationMemory(): [MemoryEntry[], (next: MemoryEntry[]) => boolean] {
  const [entries, set] = useBrowserValue<MemoryEntry[]>(MEMORY_KEY, parse, EMPTY);
  const save = useCallback((next: MemoryEntry[]) => set(next.length ? next : null), [set]);
  return [entries, save];
}
