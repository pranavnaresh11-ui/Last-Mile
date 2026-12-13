// Pure glossary helpers (isomorphic). AGENTS.md rule 11: only sourced entries take part in checks.
import type { Glossary } from "@/contracts";

export type GlossaryEntry = Glossary["entries"][number];

/** Entries that may be used by checks: status "sourced" only. */
export function sourcedEntries(glossary: Glossary | null): GlossaryEntry[] {
  return (glossary?.entries ?? []).filter((e) => e.status === "sourced");
}

/** Sourced entries whose English triggers appear in the (lowercased) English text. */
export function entriesTriggeredBy(glossary: Glossary | null, englishText: string): GlossaryEntry[] {
  const text = englishText.toLowerCase();
  return sourcedEntries(glossary).filter((e) => e.en.some((t) => t.length > 0 && text.includes(t.toLowerCase())));
}

/** All acceptable target renderings of one entry (the approved term plus its variants). */
export function acceptedRenderings(entry: GlossaryEntry): string[] {
  return [entry.target, ...entry.variants].filter((s) => s.trim().length > 0);
}
