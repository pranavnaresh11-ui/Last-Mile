"use client";

import { useState } from "react";
import { Download, Upload } from "lucide-react";
import { LimitationNote } from "@/components/common/LimitationNote";
import { cn } from "cn";
import { TOPIC_LABEL } from "./questions";
import { markKey, mergeFiles, OUTCOME_LABEL, OUTCOMES, safeFilePart, scoreAnswer, summarize, type MergeResult } from "./score";
import type { ReadbackTest } from "./spec";
import { READING_LEVEL_LABEL, type Mark, type ResultsFile, type SavedSession } from "./schema";
import { btn, downloadFile, field, Panel } from "./ui";

export function readersLabel(n: number): string {
  return `${n} reader${n === 1 ? "" : "s"} so far`;
}

function mergeMessage(r: MergeResult): string {
  const parts = [`Added ${r.added} answer file${r.added === 1 ? "" : "s"}.`];
  if (r.duplicates) parts.push(`${r.duplicates} already here, skipped.`);
  if (r.rejected.length) parts.push(`${r.rejected.length} refused.`);
  return parts.join(" ");
}

const MARKS: { value: Mark; label: string }[] = [
  { value: "correct", label: "Matches" },
  { value: "incorrect", label: "Does not match" },
  { value: "unsure", label: "Not sure" },
];

export function ResultsPanel({
  test,
  session,
  setSession,
}: {
  test: ReadbackTest;
  session: SavedSession;
  setSession: (s: SavedSession) => void;
}) {
  const [pasted, setPasted] = useState("");
  const [result, setResult] = useState<MergeResult | null>(null);
  const summary = summarize(test.questions, session.submissions, session.marks);

  const merge = (files: { name: string; json: unknown }[]) => {
    const r = mergeFiles(test.testId, session, files);
    setSession({ ...session, submissions: r.submissions, marks: r.marks });
    setResult(r);
  };

  const parse = (text: string): unknown => {
    try {
      return JSON.parse(text) as unknown;
    } catch {
      return null;
    }
  };

  const setMark = (key: string, value: Mark | null) => {
    const marks = { ...session.marks };
    if (value) marks[key] = value;
    else delete marks[key];
    setSession({ ...session, marks });
  };

  const exportResults = () => {
    const file: ResultsFile = {
      kind: "lastmile-readback-results",
      version: 1,
      testId: test.testId,
      storage: "Collected in one browser (localStorage) and exported by hand. Not stored on any server.",
      exportedAt: new Date().toISOString(),
      test: test.spec,
      submissions: session.submissions,
      marks: session.marks,
      summary,
    };
    downloadFile(`lastmile-readback-results-${safeFilePart(test.testId)}.json`, JSON.stringify(file, null, 2));
  };

  const review = session.submissions.flatMap((s) =>
    test.questions
      .filter((q) => q.kind === "open")
      .map((q) => {
        const a = s.answers.find((x) => x.questionId === q.id);
        const key = markKey(s.submissionId, q.id);
        return { s, q, a, key, scored: scoreAnswer(q, a, session.marks[key]) };
      })
      .filter((r) => r.a?.text?.trim() && r.scored.by !== "auto_match"),
  );

  const lang = test.spec.languageCode;

  return (
    <Panel id="rb-results" title="4. Results">
      <p className="text-2xl font-semibold tabular" data-testid="reader-count" aria-live="polite">
        {readersLabel(summary.readers)}
      </p>
      <LimitationNote>
        Answers are collected in this browser only (localStorage) and are not stored on any server. Export the results
        to keep them or to share them.
      </LimitationNote>

      <div className="space-y-2 rounded-md border border-border p-3">
        <p className="text-sm font-medium">Import reader answer files</p>
        <label className={btn}>
          <Upload aria-hidden className="size-4" /> Choose answer files
          <input
            type="file"
            multiple
            accept="application/json,.json"
            className="sr-only"
            onChange={async (e) => {
              const list = [...(e.target.files ?? [])];
              e.target.value = "";
              merge(await Promise.all(list.map(async (f) => ({ name: f.name, json: parse(await f.text()) }))));
            }}
          />
        </label>
        <label className="block space-y-1 text-sm">
          <span className="font-medium">Or paste one answer file</span>
          <textarea value={pasted} onChange={(e) => setPasted(e.target.value)} rows={3} className={`${field} font-mono text-xs`} />
        </label>
        <button
          type="button"
          className={btn}
          disabled={!pasted.trim()}
          onClick={() => {
            merge([{ name: "pasted text", json: parse(pasted) }]);
            setPasted("");
          }}
        >
          Add pasted answers
        </button>
        {result ? (
          <div aria-live="polite" className="text-sm">
            <p>{mergeMessage(result)}</p>
            {result.rejected.length ? (
              <ul className="list-disc pl-5 text-lm-severity">
                {result.rejected.map((r, i) => (
                  <li key={i}>
                    {r.name}: {r.reason}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </div>

      {summary.readers > 0 ? (
        <>
          {summary.doNot.total > 0 ? (
            <p className="text-sm" data-testid="donot-summary">
              <span className="font-medium">“Do not” instructions:</span> {summary.doNot.correct} of {summary.doNot.total} answers
              matched the source (No). {summary.doNot.incorrect} answered Yes, {summary.doNot.unsure} not sure,{" "}
              {summary.doNot.noAnswer} no answer.
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">The source facts have no “do not” instruction.</p>
          )}
          {summary.paperEntries ? (
            <p className="text-xs text-muted-foreground">{summary.paperEntries} of these were typed in from paper sheets.</p>
          ) : null}
          <p className="text-xs text-muted-foreground">
            Counts only, from {summary.readers} reader{summary.readers === 1 ? "" : "s"}. A handful of readers is not a
            measured rate.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[36rem] text-left text-sm">
              <caption className="sr-only">Answers per question</caption>
              <thead>
                <tr className="border-b border-border">
                  <th scope="col" className="py-2 pr-3 font-medium">
                    Question
                  </th>
                  {OUTCOMES.map((o) => (
                    <th key={o} scope="col" className="px-2 py-2 text-right font-medium">
                      {OUTCOME_LABEL[o]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {test.questions.map((q, i) => {
                  const c = summary.questions[i]!.counts;
                  return (
                    <tr key={q.id} className="border-b border-border/60 align-top">
                      <th scope="row" className="py-2 pr-3 font-normal">
                        <span className="block text-xs text-muted-foreground">{TOPIC_LABEL[q.topic]}</span>
                        {q.expectedFact}
                      </th>
                      {OUTCOMES.map((o) => (
                        <td key={o} className={cn("tabular px-2 py-2 text-right", o === "incorrect" && c[o] > 0 && "text-lm-severity")}>
                          {c[o]}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="space-y-2">
            <h3 className="text-sm font-semibold">Written answers to review ({summary.needsReview} waiting)</h3>
            {review.length === 0 ? (
              <p className="text-sm text-muted-foreground">No written answers need review.</p>
            ) : (
              <ul className="space-y-2">
                {review.map(({ s, q, a, key, scored }) => (
                  <li key={key} className="space-y-1 rounded-md border border-border p-2 text-sm">
                    <p className="text-xs text-muted-foreground">
                      {s.readerCode || s.submissionId.slice(0, 8)} · {READING_LEVEL_LABEL[s.readingLevel]} · {TOPIC_LABEL[q.topic]}
                    </p>
                    <p>
                      <span className="text-muted-foreground">Source fact:</span> {q.expectedFact}
                    </p>
                    <p>
                      <span className="text-muted-foreground">Reader wrote:</span>{" "}
                      <span lang={lang} dir="auto">
                        {a?.text}
                      </span>
                    </p>
                    <fieldset className="flex flex-wrap gap-3">
                      <legend className="sr-only">Your judgement for this answer</legend>
                      {MARKS.map((m) => (
                        <label key={m.value} className="inline-flex items-center gap-1.5">
                          <input
                            type="radio"
                            name={key}
                            checked={scored.by === "coordinator" && scored.outcome === m.value}
                            onChange={() => setMark(key, m.value)}
                          />
                          {m.label}
                        </label>
                      ))}
                      {session.marks[key] ? (
                        <button type="button" className="text-xs underline" onClick={() => setMark(key, null)}>
                          Clear
                        </button>
                      ) : null}
                    </fieldset>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <button type="button" className={btn} onClick={exportResults} disabled={summary.readers === 0}>
          <Download aria-hidden className="size-4" /> Export results (.json)
        </button>
        <button
          type="button"
          className={btn}
          disabled={summary.readers === 0}
          onClick={() => {
            if (window.confirm(`Remove all ${summary.readers} answer files from this browser? Export them first to keep them.`)) {
              setSession({ ...session, submissions: [], marks: {} });
              setResult(null);
            }
          }}
        >
          Clear answers
        </button>
      </div>
    </Panel>
  );
}
