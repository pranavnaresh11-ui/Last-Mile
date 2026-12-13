"use client";

import { useState } from "react";
import { SOURCE_GUARD_CHECK_MAX_CHARS, SOURCE_GUARD_CHECK_NOTE, type SourceGuardCheckResponse } from "./shared";

/** P4 (R-B-28): one button, one result block. Advisory only; never changes the gate result or SourceGuard's rules. */
export function SourceGuardCheckPanel({ sourceText }: { sourceText: string }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<SourceGuardCheckResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const head = sourceText.trim().slice(0, SOURCE_GUARD_CHECK_MAX_CHARS);
  const cut = sourceText.trim().length > SOURCE_GUARD_CHECK_MAX_CHARS ? head.lastIndexOf(". ") : -1;
  const text = cut > 0 ? head.slice(0, cut + 1) : head;
  const truncated = sourceText.trim().length > SOURCE_GUARD_CHECK_MAX_CHARS;

  async function run() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/source-guard-check", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sourceText: text }),
      });
      if (!res.ok) {
        setResult(null);
        setError("The advisory source check could not run for this text.");
        return;
      }
      setResult((await res.json()) as SourceGuardCheckResponse);
    } catch {
      setResult(null);
      setError("The advisory source check could not be reached.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="Advisory source check" className="space-y-2 rounded-md border border-dashed border-border p-3" data-testid="source-guard-check">
      <p className="text-xs text-muted-foreground">{SOURCE_GUARD_CHECK_NOTE}</p>
      <button
        type="button"
        onClick={run}
        disabled={busy || !text}
        className="rounded-md border border-border px-3 py-1.5 text-sm font-medium disabled:opacity-50"
      >
        {busy ? "Checking..." : "Run advisory source check"}
      </button>
      {truncated ? <p className="text-xs text-muted-foreground">Only the first part of the alert (up to {SOURCE_GUARD_CHECK_MAX_CHARS} characters, ending at a full sentence) is sent.</p> : null}
      {error ? <p className="text-sm text-lm-warning">{error}</p> : null}
      {result ? (
        result.available ? (
          <div className="space-y-1">
            <p className="text-xs font-semibold text-muted-foreground">
              Advisory findings by <code>{result.model}</code>
            </p>
            {result.findings.length === 0 ? (
              <p className="text-sm">The model reported no issues.</p>
            ) : (
              <ul className="list-disc space-y-1 pl-5 text-sm">
                {result.findings.map((f, i) => (
                  <li key={i}>
                    <span className={f.severity === "warning" ? "font-semibold text-lm-warning" : "text-muted-foreground"}>
                      {f.severity === "warning" ? "Warning" : "Info"}:
                    </span>{" "}
                    {f.issue}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Advisory source check unavailable: {result.reason}</p>
        )
      ) : null}
    </section>
  );
}
