"use client";

import Link from "next/link";
import { useState } from "react";
import { CircleCheck, CircleX } from "lucide-react";
import { COPY } from "@/contracts";
import { LimitationNote } from "@/components/common/LimitationNote";
import { cn } from "cn";
import { scoreDrills, scoreLine, type DrillQuestion } from "./drillScore";

export interface DrillSet {
  code: string;
  name: string;
  nativeName: string;
  questions: DrillQuestion[];
  unavailableReason: string | null;
}

const btn = "inline-flex h-8 items-center rounded-md border border-border px-3 text-sm hover:bg-accent disabled:opacity-50";

export function DrillView({ sets }: { sets: DrillSet[] }) {
  const firstWith = sets.find((s) => s.questions.length > 0) ?? sets[0];
  const [code, setCode] = useState(firstWith?.code ?? "");
  // Answers are kept in this tab only. The first choice for a question is final, so the score is honest.
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const set = sets.find((s) => s.code === code) ?? null;
  const questions = set?.questions ?? [];
  const score = scoreDrills(questions, answers);

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold">Keep the &ldquo;do not&rdquo; drill</h1>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Practice spotting the most dangerous translation error: a &ldquo;do not&rdquo; that disappears. Each question shows an official FCC English template and two versions of its translation. Pick the one that still says
          &ldquo;do not.&rdquo;
        </p>
        <LimitationNote>
          One version is the FCC&rsquo;s official human translation. The other is the same text with its negation words removed by Last Mile&rsquo;s test harness, using only the negation words our researchers sourced. {COPY.seededLabel}
        </LimitationNote>
        <p className="text-sm">
          <Link href="/prepare/library" className="text-lm-accent underline underline-offset-2 hover:no-underline">
            Back to the preparedness library
          </Link>
        </p>
      </header>

      <div className="flex flex-wrap items-end gap-4">
        <label className="space-y-1 text-sm">
          <span className="block">Language</span>
          <select
            value={code}
            onChange={(e) => {
              setCode(e.target.value);
              setAnswers({});
            }}
            className="h-9 rounded-md border border-border bg-background px-2 text-sm"
          >
            {sets.map((s) => (
              <option key={s.code} value={s.code}>
                {s.name} ({s.nativeName}){s.questions.length === 0 ? " (not available yet)" : ""}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className={btn} onClick={() => setAnswers({})} disabled={score.answered === 0}>
          Start over
        </button>
      </div>

      <p role="status" aria-live="polite" className="rounded-md border border-border bg-card px-3 py-2 text-sm font-medium">
        Your score: {scoreLine(score)} Kept only in this browser tab; nothing is saved or sent.
      </p>

      {set && questions.length === 0 ? (
        <p className="rounded-lg border border-border bg-card p-4 text-sm text-muted-foreground">
          <span className="font-medium text-foreground">Not available yet for {set.name}.</span> {set.unavailableReason}
        </p>
      ) : null}

      <ol className="space-y-4">
        {questions.map((q, i) => {
          const picked = answers[q.id];
          const right = q.options.find((o) => o.correct)!;
          return (
            <li key={q.id} className="rounded-lg border border-border bg-card p-4">
              <fieldset className="space-y-3">
                <legend className="font-semibold">
                  {i + 1}. {q.fccTitle}
                </legend>
                <div className="space-y-1">
                  <p className="text-xs font-medium text-muted-foreground uppercase">English (FCC template)</p>
                  <p lang="en" className="text-sm">
                    {q.sourceText}
                  </p>
                </div>
                <p className="text-sm font-medium">Which translation keeps the &ldquo;do not&rdquo;?</p>
                <div className="grid gap-3 md:grid-cols-2">
                  {q.options.map((o) => {
                    const chosen = picked === o.label;
                    return (
                      <label
                        key={o.label}
                        className={cn(
                          "flex cursor-pointer gap-2 rounded-md border border-border bg-background p-3 text-sm",
                          picked && o.correct && "border-lm-pass/60",
                          chosen && !o.correct && "border-lm-severity/60",
                          picked && "cursor-default",
                        )}
                      >
                        <input
                          type="radio"
                          name={q.id}
                          value={o.label}
                          checked={chosen}
                          disabled={!!picked}
                          onChange={() => setAnswers((a) => (a[q.id] ? a : { ...a, [q.id]: o.label }))}
                          className="mt-1"
                          aria-label={`Version ${o.label}`}
                        />
                        <span>
                          <span className="font-semibold">Version {o.label}: </span>
                          <span lang={q.languageCode}>{o.text}</span>
                        </span>
                      </label>
                    );
                  })}
                </div>
                {picked ? (
                  <div className="space-y-1 text-sm" aria-live="polite">
                    <p className={cn("flex items-center gap-1.5 font-semibold", picked === right.label ? "text-lm-pass" : "text-lm-severity")}>
                      {picked === right.label ? <CircleCheck aria-hidden className="size-4" /> : <CircleX aria-hidden className="size-4" />}
                      {picked === right.label ? "Correct." : "Not this one."} Version {right.label} is the FCC&rsquo;s official translation.
                    </p>
                    <p className="text-muted-foreground">
                      The other version is a seeded test. {q.plantedError} The English says: {q.englishNegations.map((n) => `"${n}"`).join(", ")}.
                    </p>
                  </div>
                ) : null}
              </fieldset>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
