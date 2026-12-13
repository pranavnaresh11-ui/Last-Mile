import { z } from "zod";
import { FormatSchema, type Format, type GateResult } from "@/contracts";
import { hashText } from "@/core/gate/status";
import { isEdited, isPlaceholderGate, type StudioState } from "@/features/studio/logic";

/**
 * Translation memory (planned item, built browser-only). Each entry is one text that passed the server's
 * automated checks: the English source it was made from and the translation the gate passed.
 * Entries are suggestions only. A reused translation is new, unchecked text and must pass the gate again.
 */

export const MEMORY_KEY = "lastmile.translationMemory.v1";
export const MEMORY_MAX = 500;

const ModelIdsSchema = z.object({
  generator: z.string().nullable(),
  verifier: z.string().nullable(),
  extractor: z.string().nullable(),
});

export const MemoryEntrySchema = z.object({
  id: z.string().min(1).max(200),
  sourceText: z.string().min(1).max(4000),
  translation: z.string().min(1).max(2000),
  languageCode: z.string().min(1).max(20),
  format: FormatSchema,
  modelIds: ModelIdsSchema,
  textHash: z.string().regex(/^[0-9a-f]{64}$/),
  alertId: z.string().max(300).nullable(),
  /** The server's checkedAt for the passing run (ISO). */
  passedAt: z.string().min(1),
  /** When this browser stored it (ISO). */
  storedAt: z.string().min(1),
  /** True when the pass came from the demo's precomputed results (real runs, stored earlier). */
  precomputed: z.boolean(),
});
export type MemoryEntry = z.infer<typeof MemoryEntrySchema>;

export const MemoryFileSchema = z.object({
  kind: z.literal("lastmile-translation-memory"),
  version: z.literal(1),
  exportedAt: z.string(),
  note: z.string().optional(),
  entries: z.array(MemoryEntrySchema).max(MEMORY_MAX * 4),
});
export type MemoryFile = z.infer<typeof MemoryFileSchema>;

export const MEMORY_FILE_NOTE =
  "Last Mile translation memory, stored in one browser. Every entry passed automated checks once; reused text must be checked again before export.";

/** Read stored entries; anything invalid is dropped, never repaired. */
export function parseStoredMemory(raw: unknown): MemoryEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: MemoryEntry[] = [];
  for (const item of raw) {
    const r = MemoryEntrySchema.safeParse(item);
    if (r.success) out.push(r.data);
  }
  return out;
}

/** The gate result the Studio is showing, if it is a real, unedited server pass. Otherwise null. */
export function rememberablePass(state: StudioState): GateResult | null {
  const g = state.gate;
  if (!g || isPlaceholderGate(g) || isEdited(state)) return null;
  if (g.status !== "passed_automated") return null;
  if (!/^[0-9a-f]{64}$/.test(g.textHash)) return null;
  return g;
}

export function entryId(languageCode: string, format: Format, textHash: string, sourceText: string): string {
  return `${languageCode}|${format}|${textHash.slice(0, 16)}|${hashText(sourceText).slice(0, 16)}`;
}

export function entryFromGate(gate: GateResult, sourceText: string, storedAt: string): MemoryEntry {
  return {
    id: entryId(gate.languageCode, gate.format, gate.textHash, sourceText),
    sourceText,
    translation: gate.candidateText,
    languageCode: gate.languageCode,
    format: gate.format,
    modelIds: gate.modelIds,
    textHash: gate.textHash,
    alertId: gate.alertId,
    passedAt: gate.checkedAt,
    storedAt,
    precomputed: gate.precomputed,
  };
}

/** Insert or refresh one entry (same id keeps the newest pass). Newest first, capped. */
export function upsertEntry(entries: MemoryEntry[], entry: MemoryEntry): MemoryEntry[] {
  const rest = entries.filter((e) => e.id !== entry.id);
  return sortNewest([entry, ...rest]).slice(0, MEMORY_MAX);
}

export function hasEntry(entries: MemoryEntry[], id: string): boolean {
  return entries.some((e) => e.id === id);
}

export function removeEntry(entries: MemoryEntry[], id: string): MemoryEntry[] {
  return entries.filter((e) => e.id !== id);
}

function sortNewest(entries: MemoryEntry[]): MemoryEntry[] {
  return [...entries].sort((a, b) => Date.parse(b.passedAt) - Date.parse(a.passedAt));
}

/** Merge an imported file into the local memory. Same id: keep the later pass. */
export function mergeMemory(local: MemoryEntry[], incoming: MemoryEntry[]): { entries: MemoryEntry[]; added: number; updated: number } {
  const byId = new Map(local.map((e) => [e.id, e]));
  let added = 0;
  let updated = 0;
  for (const e of incoming) {
    const have = byId.get(e.id);
    if (!have) {
      byId.set(e.id, e);
      added++;
    } else if (Date.parse(e.passedAt) > Date.parse(have.passedAt)) {
      byId.set(e.id, e);
      updated++;
    }
  }
  return { entries: sortNewest([...byId.values()]).slice(0, MEMORY_MAX), added, updated };
}

export function toMemoryFile(entries: MemoryEntry[], exportedAt: string): MemoryFile {
  return { kind: "lastmile-translation-memory", version: 1, exportedAt, note: MEMORY_FILE_NOTE, entries };
}

export type ImportResult = { ok: true; entries: MemoryEntry[] } | { ok: false; error: string };

export function parseMemoryFile(text: string): ImportResult {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, error: "This file is not valid JSON." };
  }
  const r = MemoryFileSchema.safeParse(json);
  if (!r.success) {
    const where = r.error.issues[0]?.path.join(".") || "file";
    return { ok: false, error: `This is not a Last Mile translation memory file (problem at "${where}"). Nothing was imported.` };
  }
  return { ok: true, entries: r.data.entries };
}

/* ---------- matching recurring phrases ---------- */

export function normalizeSentence(s: string): string {
  return s.normalize("NFC").toLowerCase().replace(/\s+/g, " ").replace(/[.!?;:,]+$/u, "").trim();
}

/** Sentences of an English source, normalized. Very short fragments are not "phrases". */
export function sourcePhrases(text: string, minLength = 12): string[] {
  const parts = text
    .normalize("NFC")
    .split(/(?<=[.!?])\s+|\n+/u)
    .map(normalizeSentence)
    .filter((p) => p.length >= minLength);
  return [...new Set(parts)];
}

export interface MemoryMatch {
  entry: MemoryEntry;
  /** Same English source, word for word (after spacing and case). */
  exact: boolean;
  /** Phrases (sentences) of the current source that also appear in the entry's source. */
  shared: string[];
  total: number;
  sameFormat: boolean;
}

/**
 * Entries for this language whose English source shares at least one sentence with the current source.
 * Exact source matches first, then by shared sentences, then newest pass.
 */
export function findMatches(entries: MemoryEntry[], sourceText: string, languageCode: string, format: Format, limit = 5): MemoryMatch[] {
  const phrases = sourcePhrases(sourceText);
  if (phrases.length === 0) return [];
  const normSource = normalizeSentence(sourceText);
  const matches: MemoryMatch[] = [];
  for (const entry of entries) {
    if (entry.languageCode !== languageCode) continue;
    const exact = normalizeSentence(entry.sourceText) === normSource;
    const theirs = new Set(sourcePhrases(entry.sourceText));
    const shared = phrases.filter((p) => theirs.has(p));
    if (!exact && shared.length === 0) continue;
    matches.push({ entry, exact, shared, total: phrases.length, sameFormat: entry.format === format });
  }
  return matches
    .sort(
      (a, b) =>
        Number(b.exact) - Number(a.exact) ||
        Number(b.sameFormat) - Number(a.sameFormat) ||
        b.shared.length - a.shared.length ||
        Date.parse(b.entry.passedAt) - Date.parse(a.entry.passedAt),
    )
    .slice(0, limit);
}

/** "Previously passed on 13 Dec 2026" (date only, in the viewer's locale and time zone). */
export function passedOnLabel(iso: string, locale?: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Previously passed (date unknown)";
  return `Previously passed on ${d.toLocaleDateString(locale, { year: "numeric", month: "short", day: "numeric" })}`;
}

export function matchLabel(m: MemoryMatch): string {
  if (m.exact) return "Same English source";
  return `Shares ${m.shared.length} of ${m.total} sentence${m.total === 1 ? "" : "s"} with this alert`;
}
