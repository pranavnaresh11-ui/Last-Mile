"use client";

import { useMemo, useRef, useState } from "react";
import { Download, Trash2, Upload } from "lucide-react";
import { LimitationNote } from "@/components/common/LimitationNote";
import { ModelName } from "@/components/common/ModelName";
import { downloadJson } from "./browserStore";
import { mergeMemory, parseMemoryFile, passedOnLabel, removeEntry, toMemoryFile } from "./logic";
import { formatLabel, STORED_HERE } from "./MemoryPanel";
import { useTranslationMemory } from "./useMemory";

export function MemoryView() {
  const [entries, save] = useTranslationMemory();
  const [lang, setLang] = useState("all");
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const languages = useMemo(() => [...new Set(entries.map((e) => e.languageCode))].sort(), [entries]);
  const shown = lang === "all" ? entries : entries.filter((e) => e.languageCode === lang);

  const onImport = async (file: File | undefined) => {
    if (!file) return;
    const parsed = parseMemoryFile(await file.text());
    if (!parsed.ok) {
      setMessage({ tone: "error", text: parsed.error });
    } else {
      const merged = mergeMemory(entries, parsed.entries);
      const ok = save(merged.entries);
      setMessage(
        ok
          ? { tone: "ok", text: `Imported ${merged.added} new and ${merged.updated} updated entr${merged.added + merged.updated === 1 ? "y" : "ies"}. Imported entries are suggestions; they must pass the checks again here.` }
          : { tone: "error", text: "This browser refused to store the import (storage is full or blocked)." },
      );
    }
    if (fileRef.current) fileRef.current.value = "";
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Translation memory</h1>
        <p className="text-sm text-muted-foreground">
          Texts that passed the server&apos;s automated checks in the Translation Studio, kept so recurring phrases can be reused.
        </p>
        <p className="inline-flex rounded-md border border-lm-warning/60 px-2 py-1 text-sm font-medium text-lm-warning" data-testid="stored-here">
          {STORED_HERE} No account or server copy exists. Export a file to keep or share it.
        </p>
      </header>

      <LimitationNote>
        A remembered translation is a suggestion, never a pass. When you reuse one in the Studio it starts as unchecked text and has to
        pass the server&apos;s checks again before export. Imported files are not signed, so their dates and model names are what the file says.
      </LimitationNote>

      <section aria-label="Memory file" className="flex flex-wrap items-end gap-3 rounded-lg border border-border bg-card p-4">
        <button
          type="button"
          disabled={entries.length === 0}
          onClick={() => downloadJson(`lastmile-translation-memory-${new Date().toISOString().slice(0, 10)}.json`, toMemoryFile(entries, new Date().toISOString()))}
          className="inline-flex h-9 items-center gap-2 rounded-md border border-border px-3 text-sm disabled:opacity-50"
        >
          <Download aria-hidden className="size-4" /> Export memory (.json)
        </button>
        <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border border-border px-3 text-sm">
          <Upload aria-hidden className="size-4" /> Import memory file
          <input ref={fileRef} type="file" accept="application/json,.json" className="sr-only" onChange={(e) => void onImport(e.target.files?.[0])} />
        </label>
        {languages.length > 1 ? (
          <label className="space-y-1 text-sm">
            <span className="block font-medium">Language</span>
            <select value={lang} onChange={(e) => setLang(e.target.value)} className="h-9 rounded-md border border-border bg-background px-2 text-sm">
              <option value="all">All languages</option>
              {languages.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <button
          type="button"
          disabled={entries.length === 0}
          onClick={() => {
            if (window.confirm("Delete every translation memory entry in this browser?")) {
              save([]);
              setMessage({ tone: "ok", text: "Translation memory cleared in this browser." });
            }
          }}
          className="ml-auto inline-flex h-9 items-center gap-2 rounded-md border border-lm-severity/60 px-3 text-sm text-lm-severity disabled:opacity-50"
        >
          <Trash2 aria-hidden className="size-4" /> Clear all
        </button>
      </section>

      <div aria-live="polite">
        {message ? (
          <p role={message.tone === "error" ? "alert" : undefined} className={message.tone === "error" ? "text-sm text-lm-severity" : "text-sm"}>
            {message.text}
          </p>
        ) : null}
      </div>

      <section aria-labelledby="tm-list-h" className="space-y-2">
        <h2 id="tm-list-h" className="text-base font-semibold">
          Entries ({shown.length})
        </h2>
        {shown.length === 0 ? (
          <p className="rounded-lg border border-border bg-card p-4 text-sm text-muted-foreground">
            Nothing stored yet. A text is added when it passes the server&apos;s automated checks in the Translation Studio in this browser.
          </p>
        ) : (
          <ul className="space-y-3">
            {shown.map((e) => (
              <li key={e.id} className="space-y-2 rounded-lg border border-border bg-card p-4 text-sm">
                <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">{passedOnLabel(e.passedAt)}</span>
                  <span>{e.languageCode}</span>
                  <span>{formatLabel(e.format)}</span>
                  {e.precomputed ? <span>precomputed demo result</span> : null}
                  {e.alertId ? <span>alert {e.alertId}</span> : null}
                  <span className="tabular">hash {e.textHash.slice(0, 12)}</span>
                </p>
                <div className="grid gap-3 md:grid-cols-2">
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">English source</p>
                    <p className="whitespace-pre-wrap">{e.sourceText}</p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">Translation that passed</p>
                    <p lang={e.languageCode} className="whitespace-pre-wrap">
                      {e.translation}
                    </p>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  Writer <ModelName id={e.modelIds.generator} /> · checker <ModelName id={e.modelIds.verifier} />
                </p>
                <button
                  type="button"
                  onClick={() => save(removeEntry(entries, e.id))}
                  aria-label={`Delete the ${e.languageCode} ${formatLabel(e.format)} entry from ${passedOnLabel(e.passedAt).replace("Previously passed on ", "")}`}
                  className="inline-flex h-8 items-center gap-1 rounded-md border border-border px-3 text-xs"
                >
                  <Trash2 aria-hidden className="size-3.5" /> Delete
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
