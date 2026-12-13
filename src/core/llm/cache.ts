/**
 * Spec 13.5: in-memory LRU (500 entries) keyed by sha256(model + prompt version + inputs).
 * Scripts (harness, demo precompute) can pass a FileCache instead so results survive restarts.
 */
import fs from "node:fs";
import path from "node:path";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";

export interface JsonCache {
  get(key: string): unknown;
  set(key: string, value: unknown): void;
}

/** Stable key: sha256 over the parts joined with a separator that cannot appear in normal text. */
export function cacheKey(parts: ReadonlyArray<string | number>): string {
  return bytesToHex(sha256(utf8ToBytes(parts.map(String).join("␞"))));
}

export class LruCache implements JsonCache {
  private readonly map = new Map<string, unknown>();
  constructor(private readonly max = 500) {}

  get(key: string): unknown {
    if (!this.map.has(key)) return undefined;
    const value = this.map.get(key);
    this.map.delete(key);
    this.map.set(key, value); // move to most-recent
    return value;
  }

  set(key: string, value: unknown): void {
    if (this.map.has(key)) this.map.delete(key);
    this.map.set(key, value);
    while (this.map.size > this.max) {
      const oldest = this.map.keys().next().value;
      if (oldest === undefined) break;
      this.map.delete(oldest);
    }
  }

  get size(): number {
    return this.map.size;
  }
}

/** One JSON file per key under `dir` (e.g. data/harness/cache, data/demo/cache; both gitignored). */
export class FileCache implements JsonCache {
  constructor(private readonly dir: string) {}

  private file(key: string): string {
    return path.join(this.dir, `${key}.json`);
  }

  get(key: string): unknown {
    try {
      return JSON.parse(fs.readFileSync(this.file(key), "utf8"));
    } catch {
      return undefined;
    }
  }

  set(key: string, value: unknown): void {
    fs.mkdirSync(this.dir, { recursive: true });
    fs.writeFileSync(this.file(key), JSON.stringify(value));
  }
}

/** Process-wide cache for server routes. */
export const sharedLlmCache = new LruCache(500);
