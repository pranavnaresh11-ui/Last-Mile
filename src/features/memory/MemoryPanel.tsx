"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { Format } from "@/contracts";
import { LimitationNote } from "@/components/common/LimitationNote";
import { FORMAT_TABS, type StudioState } from "@/features/studio/logic";
import { entryFromGate, findMatches, hasEntry, matchLabel, passedOnLabel, rememberablePass, upsertEntry, entryId } from "./logic";
import { useTranslationMemory } from "./useMemory";

export const STORED_HERE = "Stored in this browser only.";

export function formatLabel(f: Format): string {
  return FORMAT_TABS.find((t) => t.format === f)?.label ?? f;
}

/**
 * Translation memory inside the Studio. A real, unedited server pass is saved here automatically.
 * Suggestions are never marked passed: "Use as draft" puts the text in the editor unchecked.
 */
export function MemoryPanel({
  state,
  sourceText,
  languageCode,
  languageName,
  format,
  onUse,
}: {
  state: StudioState;
  sourceText: string;
  languageCode: string;
  languageName: string;
  format: Format;
  onUse: (text: string) => void;
}) {
  const [entries, save] = useTranslationMemory();
  const [storeFailed, setStoreFailed] = useState(false);
  const pass = rememberablePass(state);
  const passId = pass ? entryId(pass.languageCode, pass.format, pass.textHash, sourceText) : null;
  const saved = passId !== null && hasEntry(entries, passId);

  // Save each real pass once. The pass itself came from the server; nothing here decides it.
  useEffect(() => {
    if (!pass || !passId || hasEntry(entries, passId)) return;
    const ok = save(upsertEntry(entries, entryFromGate(pass, sourceText, new Date().toISOString())));
    if (!ok) queueMicrotask(() => setStoreFailed(true)); // reported from a callback, not during the effect
  }, [pass, passId, entries, save, sourceText]);

  const matches = useMemo(
    () => findMatches(entries, sourceText, languageCode, format).filter((m) => m.entry.translation !== state.text),
    [entries, sourceText, languageCode, format, state.text],
  );

  return (
    <section aria-labelledby="tm-h" className="space-y-3 rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="tm-h" className="text-base font-semibold">Translation memory</h2>
        <Link href="/memory" className="text-sm text-muted-foreground underline underline-offset-2 hover:text-foreground">
          Manage, export or import
        </Link>
      </div>
      <p className="text-xs text-muted-foreground">
        {STORED_HERE} Texts that passed the server&apos;s automated checks are kept here as suggestions. A suggestion is not a pass:
        it must be checked again before export.
      </p>
      <p aria-live="polite" className="text-sm" data-testid="tm-status">
        {saved ? "This passed text is saved in translation memory." : storeFailed ? "This browser refused to store the pass (storage is full or blocked)." : null}
      </p>

      {matches.length === 0 ? (
        <p className="text-sm text-muted-foreground">No earlier passes in this browser share a sentence with this alert in {languageName}.</p>
      ) : (
        <ul className="space-y-2" aria-label="Earlier passes for recurring phrases">
          {matches.map((m) => (
            <li key={m.entry.id} className="space-y-1 rounded-md border border-border p-3 text-sm">
              <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                <span className="font-medium text-foreground">{passedOnLabel(m.entry.passedAt)}</span>
                <span>{matchLabel(m)}</span>
                <span>{formatLabel(m.entry.format)}</span>
                {m.entry.precomputed ? <span>precomputed demo result</span> : null}
              </p>
              <p lang={m.entry.languageCode} className="whitespace-pre-wrap">{m.entry.translation}</p>
              {!m.exact ? (
                <p className="text-xs text-lm-warning">The earlier English source was different. This translation may not say what this alert says.</p>
              ) : null}
              {!m.sameFormat ? (
                <p className="text-xs text-muted-foreground">It passed in another format; this format has its own length limit.</p>
              ) : null}
              <button
                type="button"
                onClick={() => onUse(m.entry.translation)}
                className="inline-flex h-8 items-center rounded-md border border-border px-3 text-sm hover:bg-muted"
              >
                Use as draft (not checked)
              </button>
            </li>
          ))}
        </ul>
      )}
      <LimitationNote>Matching compares whole English sentences. It does not align sentences inside a translation.</LimitationNote>
    </section>
  );
}
