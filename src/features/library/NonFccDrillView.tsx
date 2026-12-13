"use client";

import { useState } from "react";
import { CircleCheck, CircleX } from "lucide-react";
import { LimitationNote } from "@/components/common/LimitationNote";
import { cn } from "cn";
import { NON_FCC_DRILL_LABEL, type NonFccQuestion } from "./nonFccDrill";

const btn = "inline-flex h-8 items-center rounded-md border border-border px-3 text-sm hover:bg-accent disabled:opacity-50";

export interface NonFccDrillSet {
  code: string;
  name: string;
  nativeName: string;
  questions: NonFccQuestion[];
}

/** One question at a time, multiple choice from real sourced glossary entries, score count and citation. */
export function NonFccDrillView({ set }: { set: NonFccDrillSet }) {
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const { questions } = set;
  const q = questions[index] ?? null;
  const answered = Object.keys(answers).length;
  const correct = questions.filter((x) => {
    const pick = answers[x.id];
    return pick !== undefined && x.options.find((o) => o.label === pick)?.correct;
  }).length;
  const picked = q ? answers[q.id] : undefined;
  const right = q?.options.find((o) => o.correct);

  return (
    <section aria-labelledby="non-fcc-drill" className="space-y-4 rounded-lg border border-border bg-card p-4">
      <h2 id="non-fcc-drill" className="text-xl font-semibold">
        {set.name} (no FCC template): practice drill
      </h2>
      <LimitationNote>{NON_FCC_DRILL_LABEL}</LimitationNote>
      <p className="max-w-3xl text-sm text-muted-foreground">
        The FCC has no official {set.name} template. Each question shows a term that real alerts must keep (from our must-preserve list) and asks which {set.name} term
        our sourced glossary lists for it. Every option is a real sourced glossary term; nothing here is machine-made.
      </p>
      <p role="status" aria-live="polite" className="text-sm font-medium">
        Score: {correct} of {answered} answered correct ({questions.length} questions). Kept only in this browser tab.
      </p>
      {!q ? (
        <p className="text-sm text-muted-foreground">Not available yet for {set.name}: no sourced glossary terms to build a question from.</p>
      ) : (
        <fieldset className="space-y-3">
          <legend className="font-semibold">
            Question {index + 1} of {questions.length}: which {set.name} term keeps &ldquo;{q.english[0]}&rdquo;?
          </legend>
          <p className="text-sm">
            <span className="text-muted-foreground">English: </span>
            <span lang="en">{q.english.join(", ")}</span>
          </p>
          {q.alertTypes.length > 0 ? (
            <p className="text-xs text-muted-foreground">Must be preserved in: {q.alertTypes.map((a) => a.replaceAll("_", " ")).join(", ")}</p>
          ) : null}
          <div className="grid gap-2 sm:grid-cols-2">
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
                    aria-label={`Option ${o.label}`}
                  />
                  <span>
                    <span className="font-semibold">{o.label}: </span>
                    <span lang={set.code}>{o.text}</span>
                  </span>
                </label>
              );
            })}
          </div>
          {picked && right ? (
            <div className="space-y-1 text-sm" aria-live="polite">
              <p className={cn("flex items-center gap-1.5 font-semibold", right.label === picked ? "text-lm-pass" : "text-lm-severity")}>
                {right.label === picked ? <CircleCheck aria-hidden className="size-4" /> : <CircleX aria-hidden className="size-4" />}
                {right.label === picked ? "Correct." : "Not this one."} Our sourced glossary lists{" "}
                <span lang={set.code}>{right.text}</span> for &ldquo;{q.english[0]}&rdquo;.
              </p>
              <p className="text-muted-foreground">
                Source:{" "}
                <a href={q.source} target="_blank" rel="noreferrer" className="break-all underline underline-offset-2">
                  {q.source}
                </a>
              </p>
            </div>
          ) : null}
          <div className="flex gap-2">
            <button type="button" className={btn} disabled={index === 0} onClick={() => setIndex((i) => i - 1)}>
              Previous
            </button>
            <button type="button" className={btn} disabled={index >= questions.length - 1} onClick={() => setIndex((i) => i + 1)}>
              Next
            </button>
            <button
              type="button"
              className={btn}
              disabled={answered === 0}
              onClick={() => {
                setAnswers({});
                setIndex(0);
              }}
            >
              Start over
            </button>
          </div>
        </fieldset>
      )}
    </section>
  );
}
