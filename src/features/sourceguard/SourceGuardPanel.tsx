"use client";

import { useMemo, useState } from "react";
import { CircleCheck, CircleMinus, CircleX, TriangleAlert } from "lucide-react";
import { LimitationNote } from "@/components/common/LimitationNote";
import { cn } from "cn";
import {
  OVERALL_LABELS,
  runSourceGuard,
  SHORT_ORIGIN_LABELS,
  type ShortTextOrigin,
  type SourceGuardOverall,
  type SourceGuardStatus,
  type SourceGuardTerm,
} from "./logic";
import { SourceGuardCheckPanel } from "@/features/source-guard-check/SourceGuardCheckPanel";

const ICON: Record<SourceGuardStatus, { Icon: typeof CircleCheck; className: string; word: string }> = {
  pass: { Icon: CircleCheck, className: "text-lm-pass", word: "OK" },
  fail: { Icon: CircleX, className: "text-lm-severity", word: "Problem" },
  warn: { Icon: TriangleAlert, className: "text-lm-warning", word: "Review" },
  skip: { Icon: CircleMinus, className: "text-muted-foreground", word: "Not checked" },
};

const OVERALL_CLASS: Record<SourceGuardOverall, string> = {
  no_problems_found: "border-lm-pass/50 text-lm-pass",
  needs_review: "border-lm-warning/60 text-lm-warning",
  not_supported: "border-lm-severity/60 text-lm-severity",
  no_input: "border-border text-muted-foreground",
};

/**
 * SourceGuard (rules only, runs in the browser): is every claim in the short English phone text supported by the
 * full warning? Both texts are editable; nothing is stored or sent.
 */
export function SourceGuardPanel({
  defaultShort,
  shortOrigin,
  defaultFull,
  instructions,
  areaDesc,
  terms,
  idPrefix = "sg",
}: {
  defaultShort: string;
  shortOrigin: ShortTextOrigin;
  /** The full warning text; null lets the user paste it. */
  defaultFull: string | null;
  instructions: string | null;
  areaDesc: string | null;
  terms: SourceGuardTerm[];
  idPrefix?: string;
}) {
  const [shortText, setShortText] = useState(defaultShort);
  const [full, setFull] = useState(defaultFull ?? "");
  const edited = shortText !== defaultShort;
  const result = useMemo(
    () => runSourceGuard({ shortText, fullText: full, instructions: full === (defaultFull ?? "") ? instructions : null, areaDesc, terms }),
    [shortText, full, defaultFull, instructions, areaDesc, terms],
  );
  const h = `${idPrefix}-h`;

  return (
    <section aria-labelledby={h} data-testid="sourceguard" className="space-y-3 rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={h} className="text-base font-semibold">SourceGuard: short text vs. full warning</h2>
        <span className="text-xs text-muted-foreground">Rules only · runs in your browser · nothing is stored</span>
      </div>
      <p className="text-sm text-muted-foreground">
        Before anything is translated, every action, &quot;do not&quot;, hazard, place, time and number in the short English phone text should
        be backed by the full National Weather Service warning.
      </p>

      <label className="block text-sm">
        <span className="block font-medium">Short English phone text</span>
        <textarea
          value={shortText}
          onChange={(e) => setShortText(e.target.value)}
          maxLength={2000}
          rows={4}
          className="mt-1 block w-full rounded-md border border-border bg-background p-2 text-sm"
        />
      </label>
      <p className="text-xs text-muted-foreground">{edited ? "Your text (edited)." : SHORT_ORIGIN_LABELS[shortOrigin]}</p>

      {defaultFull === null ? (
        <label className="block text-sm">
          <span className="block font-medium">Full warning text</span>
          <textarea
            value={full}
            onChange={(e) => setFull(e.target.value)}
            maxLength={20000}
            rows={5}
            placeholder="Paste the full National Weather Service warning (description and instructions)."
            className="mt-1 block w-full rounded-md border border-border bg-background p-2 text-sm"
          />
        </label>
      ) : (
        <details className="text-sm">
          <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Full warning text SourceGuard compares against</summary>
          <p className="mt-2 max-h-64 overflow-y-auto whitespace-pre-wrap text-xs text-muted-foreground">{defaultFull}</p>
        </details>
      )}

      <div aria-live="polite" className="space-y-2">
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <span data-testid="sourceguard-overall" className={cn("inline-flex h-6 items-center rounded border px-2 text-xs font-semibold", OVERALL_CLASS[result.overall])}>
            {OVERALL_LABELS[result.overall]}
          </span>
          {result.overall !== "no_input" ? <span className="tabular text-xs text-muted-foreground">{result.characters} characters</span> : null}
        </p>
        {result.checks.length > 0 ? (
          <ul className="divide-y divide-border rounded-md border border-border">
            {result.checks.map((c) => {
              const { Icon, className, word } = ICON[c.status];
              return (
                <li key={c.id} data-sg-status={c.status} className={cn("flex items-start gap-2 px-3 py-2 text-sm", c.status === "fail" && "bg-lm-severity/5")}>
                  <Icon aria-hidden className={cn("mt-0.5 size-4 shrink-0", className)} />
                  <div className="min-w-0 flex-1">
                    <p>
                      <span className="font-medium">{c.label}</span> <span className={cn("text-xs font-semibold", className)}>{word}</span>
                    </p>
                    <p className="text-muted-foreground">{c.reason}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : null}
      </div>

      <SourceGuardCheckPanel sourceText={full} />

      <LimitationNote>
        SourceGuard is a rules-only screen, not a gate result. It recognizes protective actions and hazards only from the sourced English phrases of {result.termCount} research glossary
        concepts, finds &quot;do not&quot; by the verb that follows it, and cannot judge meaning. A person still reads
        both texts.
      </LimitationNote>
    </section>
  );
}
