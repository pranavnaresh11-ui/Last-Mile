/**
 * "I understood" taps, kept only in this browser's localStorage. Nothing is sent anywhere, so this is a
 * local preview of the flow, not delivery or acknowledgement data.
 */

export interface AckRecord {
  count: number;
  lastAt: string | null;
}

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export const ackKey = (id: string) => `lastmile.ack.v1.${id}`;

export function readAck(storage: StorageLike | null, id: string): AckRecord {
  if (!storage) return { count: 0, lastAt: null };
  try {
    const raw = storage.getItem(ackKey(id));
    if (!raw) return { count: 0, lastAt: null };
    const v = JSON.parse(raw) as Partial<AckRecord>;
    const count = typeof v.count === "number" && Number.isInteger(v.count) && v.count >= 0 ? v.count : 0;
    return { count, lastAt: typeof v.lastAt === "string" ? v.lastAt : null };
  } catch {
    return { count: 0, lastAt: null };
  }
}

/** Adds one tap. Returns the new record, or null if this browser does not allow storage. */
export function addAck(storage: StorageLike | null, id: string, now: Date = new Date()): AckRecord | null {
  if (!storage) return null;
  const next = { count: readAck(storage, id).count + 1, lastAt: now.toISOString() };
  try {
    storage.setItem(ackKey(id), JSON.stringify(next));
    return next;
  } catch {
    return null;
  }
}

export function clearAck(storage: StorageLike | null, id: string): void {
  try {
    storage?.removeItem(ackKey(id));
  } catch {
    /* storage blocked: nothing to clear */
  }
}

export function browserStorage(): StorageLike | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}
