/**
 * Browser storage for the Design Studio: projects, uploaded images and saved elements live in
 * IndexedDB on this device. Nothing is sent to a server. Every function rejects when IndexedDB is
 * unavailable (private windows, old browsers); the editor then says it could not save.
 */
import type { DesignElement, DesignProject } from "./model";

const DB_NAME = "last-mile-design-studio";
const DB_VERSION = 1;
const STORES = ["projects", "assets", "saved"] as const;
type StoreName = (typeof STORES)[number];

export interface StoredAsset {
  id: string;
  name: string;
  /** Image data URL. */
  src: string;
  width: number;
  height: number;
  createdAt: string;
}

/** A selection the person saved for reuse, positioned from its own top-left corner. */
export interface SavedElement {
  id: string;
  name: string;
  createdAt: string;
  width: number;
  height: number;
  elements: DesignElement[];
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("This browser has no local database (IndexedDB)."));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      for (const name of STORES) if (!req.result.objectStoreNames.contains(name)) req.result.createObjectStore(name, { keyPath: "id" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Could not open the local database."));
    req.onblocked = () => reject(new Error("The local database is in use by another tab."));
  });
  dbPromise.catch(() => {
    dbPromise = null;
  });
  return dbPromise;
}

async function run<T>(store: StoreName, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const req = fn(tx.objectStore(store));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = () => reject(tx.error ?? new Error("Local database error."));
    tx.onabort = () => reject(tx.error ?? new Error("The local database is full or unavailable."));
  });
}

const byNewest = <T extends { updatedAt?: string; createdAt: string }>(a: T, b: T) =>
  (b.updatedAt ?? b.createdAt).localeCompare(a.updatedAt ?? a.createdAt);

export const studioStorage = {
  listProjects: async (): Promise<DesignProject[]> => (await run<DesignProject[]>("projects", "readonly", (s) => s.getAll())).sort(byNewest),
  getProject: (id: string): Promise<DesignProject | undefined> => run<DesignProject | undefined>("projects", "readonly", (s) => s.get(id)),
  putProject: (p: DesignProject): Promise<IDBValidKey> => run("projects", "readwrite", (s) => s.put(p)),
  deleteProject: (id: string): Promise<undefined> => run("projects", "readwrite", (s) => s.delete(id)),

  listAssets: async (): Promise<StoredAsset[]> => (await run<StoredAsset[]>("assets", "readonly", (s) => s.getAll())).sort(byNewest),
  putAsset: (a: StoredAsset): Promise<IDBValidKey> => run("assets", "readwrite", (s) => s.put(a)),
  deleteAsset: (id: string): Promise<undefined> => run("assets", "readwrite", (s) => s.delete(id)),

  listSaved: async (): Promise<SavedElement[]> => (await run<SavedElement[]>("saved", "readonly", (s) => s.getAll())).sort(byNewest),
  putSaved: (a: SavedElement): Promise<IDBValidKey> => run("saved", "readwrite", (s) => s.put(a)),
  deleteSaved: (id: string): Promise<undefined> => run("saved", "readwrite", (s) => s.delete(id)),
};

export const LAST_PROJECT_KEY = "last-mile-design-last-project";

export function rememberLastProject(id: string | null): void {
  try {
    if (id) localStorage.setItem(LAST_PROJECT_KEY, id);
    else localStorage.removeItem(LAST_PROJECT_KEY);
  } catch {
    /* storage unavailable: the newest project opens instead */
  }
}

export function lastProjectId(): string | null {
  try {
    return localStorage.getItem(LAST_PROJECT_KEY);
  } catch {
    return null;
  }
}
