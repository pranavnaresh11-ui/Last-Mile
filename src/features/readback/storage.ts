import { SavedSessionSchema, type SavedSession } from "./schema";

/** Coordinator data stays in this browser (localStorage). Nothing is stored on a server. */
export const SESSION_KEY = "lastmile.readback.v1";
/** Studio → readback hand-off of one gate result, in sessionStorage for this tab only. */
export const HANDOFF_KEY = "lastmile.readback.handoff";

export const EMPTY_SESSION: SavedSession = { version: 1, spec: null, submissions: [], marks: {} };

export function readSession(storage: Pick<Storage, "getItem"> | null): SavedSession {
  try {
    const raw = storage?.getItem(SESSION_KEY);
    if (!raw) return EMPTY_SESSION;
    const parsed = SavedSessionSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : EMPTY_SESSION;
  } catch {
    return EMPTY_SESSION;
  }
}

export function writeSession(storage: Pick<Storage, "setItem" | "removeItem"> | null, s: SavedSession) {
  try {
    if (!s.spec && s.submissions.length === 0) storage?.removeItem(SESSION_KEY);
    else storage?.setItem(SESSION_KEY, JSON.stringify(s));
  } catch {
    // storage full or blocked: the page still works; export the results to keep them
  }
}

export function readHandoff(storage: Pick<Storage, "getItem"> | null): unknown {
  try {
    const raw = storage?.getItem(HANDOFF_KEY);
    return raw ? (JSON.parse(raw) as unknown) : null;
  } catch {
    return null;
  }
}
