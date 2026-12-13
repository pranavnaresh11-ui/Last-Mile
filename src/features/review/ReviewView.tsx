"use client";

import { useRef, useState } from "react";
import { Upload } from "lucide-react";
import { LimitationNote } from "@/components/common/LimitationNote";
import { GATE_FIRST_LABEL, NO_ACCOUNTS_LABEL, parseReviewFile, type ReviewFile } from "./logic";
import { ReviewWorkspace } from "./ReviewWorkspace";

/**
 * Review page: open a review file another agency sent, add comments or a decision, and download it again.
 * The file lives only in this page's memory until downloaded; nothing is uploaded anywhere.
 */
export function ReviewView() {
  const [file, setFile] = useState<ReviewFile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState<string | null>(null);
  const ref = useRef<HTMLInputElement>(null);

  const open = async (f: File | undefined) => {
    if (!f) return;
    const parsed = parseReviewFile(await f.text());
    if (ref.current) ref.current.value = "";
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    setError(null);
    setName(f.name);
    setFile(parsed.file);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Multi-agency review</h1>
        <p className="text-sm text-muted-foreground">
          Drafters, reviewers and approvers comment on each check row and record decisions in a review file that agencies pass to each other.
          Start a review from a checked text in the Translation Studio, or open a file someone sent you.
        </p>
        <p className="inline-flex rounded-md border border-lm-warning/60 px-2 py-1 text-sm font-medium text-lm-warning">{NO_ACCOUNTS_LABEL}</p>
        <p className="text-sm">{GATE_FIRST_LABEL}</p>
      </header>

      <section aria-label="Open a review file" className="space-y-2 rounded-lg border border-border bg-card p-4">
        <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border border-border px-3 text-sm">
          <Upload aria-hidden className="size-4" /> Open a review file (.json)
          <input ref={ref} type="file" accept="application/json,.json" className="sr-only" onChange={(e) => void open(e.target.files?.[0])} />
        </label>
        <p className="text-xs text-muted-foreground">The file is read in this browser. Nothing is uploaded. Download it again to keep your changes.</p>
        {error ? (
          <p role="alert" className="text-sm text-lm-severity">
            {error}
          </p>
        ) : null}
      </section>

      {file ? (
        <section aria-labelledby="rv-file-h" className="space-y-3 rounded-lg border border-border bg-card p-4">
          <h2 id="rv-file-h" className="text-base font-semibold">
            {name ?? "Review file"}
          </h2>
          <ReviewWorkspace
            file={file}
            onChange={(next) => {
              setFile(next);
              return true;
            }}
            fromFile
          />
        </section>
      ) : (
        <LimitationNote>No review file open. Review files are made in the Translation Studio after the server checks a text.</LimitationNote>
      )}
    </div>
  );
}
