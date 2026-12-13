"use client";

import { useState } from "react";
import { SECOND_READING_NOTE, type SecondReadingResponse } from "./shared";

/** P1 (R-B-28): one button, one result block. Advisory only; never changes the gate result. */
export function SecondReadingPanel({ text, languageCode }: { text: string; languageCode: string }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<SecondReadingResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/second-reading", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text, languageCode }),
      });
      if (!res.ok) {
        setResult(null);
        setError("The second reading could not run for this text.");
        return;
      }
      setResult((await res.json()) as SecondReadingResponse);
    } catch {
      setResult(null);
      setError("The second reading could not be reached.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="Advisory second reading" className="space-y-2 rounded-md border border-dashed border-border p-3" data-testid="second-reading">
      <p className="text-xs text-muted-foreground">{SECOND_READING_NOTE}</p>
      <button
        type="button"
        onClick={run}
        disabled={busy || !text.trim()}
        className="rounded-md border border-border px-3 py-1.5 text-sm font-medium disabled:opacity-50"
      >
        {busy ? "Reading..." : "Get an advisory second reading"}
      </button>
      {error ? <p className="text-sm text-lm-warning">{error}</p> : null}
      {result ? (
        result.available ? (
          <figure className="space-y-1">
            <figcaption className="text-xs font-semibold text-muted-foreground">
              Second reading (English, machine) by <code>{result.model}</code>
            </figcaption>
            <p className="text-sm">{result.backTranslation}</p>
          </figure>
        ) : (
          <p className="text-sm text-muted-foreground">
            Second reading unavailable ({result.model}): {result.reason}
          </p>
        )
      ) : null}
    </section>
  );
}
