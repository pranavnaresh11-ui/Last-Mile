"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * A tiny localStorage-backed value for features that are "stored in this browser only".
 * Nothing here talks to a server. Values are re-validated by `parse` on every read, so a hand-edited
 * or corrupt entry falls back instead of crashing the page.
 */

const EVENT = "lastmile:local-store";

function storage(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null; // private mode or blocked storage
  }
}

export function readRaw(key: string): string | null {
  try {
    return storage()?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

/** Returns false when the browser refused to store (quota, blocked storage). */
export function writeRaw(key: string, value: string | null): boolean {
  const s = storage();
  if (!s) return false;
  try {
    if (value === null) s.removeItem(key);
    else s.setItem(key, value);
  } catch {
    return false;
  }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: key }));
  return true;
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  window.addEventListener(EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(EVENT, onChange);
  };
}

const cache = new Map<string, { raw: string | null; value: unknown }>();

/** Parse once per distinct raw string so useSyncExternalStore gets a stable snapshot. */
function snapshot<T>(key: string, parse: (raw: string | null) => T): T {
  const raw = readRaw(key);
  const hit = cache.get(key);
  if (hit && hit.raw === raw) return hit.value as T;
  const value = parse(raw);
  cache.set(key, { raw, value });
  return value;
}

/**
 * Read and write one JSON value in localStorage. `serverValue` is what the server render (and a browser
 * without storage) sees. `key` may be null to mean "nothing to read yet".
 */
export function useBrowserValue<T>(key: string | null, parse: (raw: string | null) => T, serverValue: T): [T, (next: T | null) => boolean] {
  const value = useSyncExternalStore(
    subscribe,
    () => (key ? snapshot(key, parse) : serverValue),
    () => serverValue,
  );
  const set = useCallback((next: T | null) => (key ? writeRaw(key, next === null ? null : JSON.stringify(next)) : false), [key]);
  return [value, set];
}

/** Safe JSON.parse: null on any error. */
export function parseJson(raw: string | null): unknown {
  if (raw === null) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function downloadJson(name: string, value: unknown): void {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

/** Read a user-chosen file as text (import). */
export function readFileText(file: File): Promise<string> {
  return file.text();
}
