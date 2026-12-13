"use client";

import { useState } from "react";
import type { ReadbackTest } from "./spec";
import { newSubmissionId } from "./score";
import { READING_LEVEL_LABEL, type AnswerFile, type Choice, type ReadingLevel } from "./schema";
import { btnPrimary, field, languageName, MessageText } from "./ui";

const CHOICES: { value: Choice; label: string }[] = [
  { value: "yes", label: "Yes" },
  { value: "no", label: "No" },
  { value: "unsure", label: "Not sure" },
];

/**
 * The reader's form. Used on the reader page (link) and by the coordinator to type in a paper sheet.
 * It never shows the expected answers.
 */
export function ReaderForm({
  test,
  entryMode,
  onSubmit,
  submitLabel,
}: {
  test: ReadbackTest;
  entryMode: AnswerFile["entryMode"];
  onSubmit: (file: AnswerFile) => void;
  submitLabel: string;
}) {
  const { spec, questions } = test;
  const lang = spec.languageCode;
  const [readerCode, setReaderCode] = useState("");
  const [level, setLevel] = useState<ReadingLevel>("not_said");
  const [choices, setChoices] = useState<Record<string, Choice | undefined>>({});
  const [texts, setTexts] = useState<Record<string, string>>({});
  const prefix = entryMode === "paper" ? "paper" : "reader";

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      kind: "lastmile-readback-answers",
      version: 1,
      submissionId: newSubmissionId(),
      testId: test.testId,
      languageCode: lang,
      readerCode: readerCode.trim().slice(0, 40),
      readingLevel: level,
      entryMode,
      answeredAt: new Date().toISOString(),
      answers: questions.map((q) => ({
        questionId: q.id,
        choice: q.kind === "yesno" ? (choices[q.id] ?? null) : null,
        text: q.kind === "open" ? (texts[q.id]?.trim() ? texts[q.id]!.trim().slice(0, 1000) : null) : null,
      })),
    });
  };

  return (
    <form onSubmit={submit} className="space-y-5" aria-label={entryMode === "paper" ? "Enter answers from a paper sheet" : "Your answers"}>
      <div className="space-y-2">
        <p className="text-sm font-medium">The message ({languageName(lang)})</p>
        <MessageText text={spec.text} lang={lang} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block space-y-1 text-sm">
          <span className="font-medium">Reader code (optional)</span>
          <input
            value={readerCode}
            onChange={(e) => setReaderCode(e.target.value)}
            maxLength={40}
            placeholder="e.g. R1"
            className={field}
            aria-describedby={`${prefix}-code-help`}
          />
          <span id={`${prefix}-code-help`} className="block text-xs text-muted-foreground">
            Please do not type a name, phone number or email.
          </span>
        </label>
        <fieldset className="space-y-1 text-sm">
          <legend className="font-medium">How well do you read {languageName(lang)}?</legend>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {(Object.keys(READING_LEVEL_LABEL) as ReadingLevel[]).map((l) => (
              <label key={l} className="inline-flex items-center gap-2">
                <input type="radio" name={`${prefix}-level`} value={l} checked={level === l} onChange={() => setLevel(l)} />
                {READING_LEVEL_LABEL[l]}
              </label>
            ))}
          </div>
        </fieldset>
      </div>

      <ol className="space-y-4">
        {questions.map((q, i) => {
          const translated = spec.promptTranslations[q.id]?.trim();
          const labelId = `${prefix}-q-${q.id}`;
          return (
            <li key={q.id} className="space-y-2 rounded-md border border-border p-3">
              <div id={labelId} className="space-y-1">
                <p className="text-xs text-muted-foreground">Question {i + 1}</p>
                {translated ? (
                  <p lang={lang} dir="auto" className="text-base font-medium">
                    {translated}
                  </p>
                ) : null}
                <p className={translated ? "text-sm text-muted-foreground" : "text-base font-medium"}>{q.prompt}</p>
                {q.subject ? <p className="text-base font-semibold">“{q.subject}”</p> : null}
              </div>
              {q.kind === "yesno" ? (
                <div role="radiogroup" aria-labelledby={labelId} className="flex flex-wrap gap-4 text-sm">
                  {CHOICES.map((c) => (
                    <label key={c.value} className="inline-flex items-center gap-2">
                      <input
                        type="radio"
                        name={`${prefix}-${q.id}`}
                        value={c.value}
                        checked={choices[q.id] === c.value}
                        onChange={() => setChoices((s) => ({ ...s, [q.id]: c.value }))}
                      />
                      {c.label}
                    </label>
                  ))}
                </div>
              ) : (
                <textarea
                  aria-labelledby={labelId}
                  lang={lang}
                  dir="auto"
                  rows={2}
                  maxLength={1000}
                  value={texts[q.id] ?? ""}
                  onChange={(e) => setTexts((s) => ({ ...s, [q.id]: e.target.value }))}
                  placeholder={`Answer in ${languageName(lang)} or any language you like`}
                  className={field}
                />
              )}
            </li>
          );
        })}
      </ol>

      <button type="submit" className={btnPrimary}>
        {submitLabel}
      </button>
    </form>
  );
}
