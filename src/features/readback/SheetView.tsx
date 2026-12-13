"use client";

import { useState } from "react";
import { Printer } from "lucide-react";
import { ErrorState } from "@/components/common/ErrorState";
import { buildTest, decodeFragment } from "./spec";
import { READING_LEVEL_LABEL } from "./schema";
import { btnPrimary, languageName } from "./ui";

/* Print: hide the site chrome and print dark-on-white. Scoped to this page only (the style tag lives here). */
const PRINT_CSS = `@media print {
  body > div > header, body header.sticky, footer, nav, .readback-no-print, a[href="#main"] { display: none !important; }
  html, body, main, .readback-sheet, .readback-sheet * { background: #fff !important; color: #000 !important; border-color: #000 !important; }
  .readback-sheet li { break-inside: avoid; }
}`;

/** Printable sheet for readers without a phone or computer. Answers are typed back in by the coordinator. */
export default function SheetView() {
  const [decoded] = useState(() => decodeFragment(window.location.hash));
  if (!decoded.ok) return <ErrorState error={new Error(decoded.error)} title="This sheet link cannot be opened" />;
  const test = buildTest(decoded.spec);
  const { spec, questions } = test;
  const lang = spec.languageCode;

  return (
    <div className="space-y-4">
      <style>{PRINT_CSS}</style>
      <div className="readback-no-print flex flex-wrap items-center gap-3">
        <button type="button" className={btnPrimary} onClick={() => window.print()}>
          <Printer aria-hidden className="size-4" /> Print this sheet
        </button>
        <p className="text-sm text-muted-foreground">
          After the reader fills it in, open the coordinator page and use “Enter answers from a paper sheet”.
        </p>
      </div>

      <article className="readback-sheet space-y-4 rounded-lg border border-border p-4 print:border-0 print:p-0">
        <p className="text-sm">
          Comprehension check · {languageName(lang)} · Test <span className="tabular">{test.testId}</span>
        </p>
        <p className="text-sm">
          Read the message the way you would if it arrived on your phone, then answer. Circle one answer for yes/no
          questions. Write other answers in any language. Please do not write your name.
        </p>
        <p
          lang={lang}
          dir="auto"
          className="rounded-md border-2 border-border p-3 text-xl leading-relaxed whitespace-pre-wrap"
        >
          {spec.text}
        </p>
        <p className="text-sm">
          Reader code: ________ &nbsp; How well do you read {languageName(lang)}? (circle){" "}
          {Object.values(READING_LEVEL_LABEL)
            .filter((l) => l !== "Not said")
            .join(" / ")}
        </p>
        <ol className="space-y-4">
          {questions.map((q, i) => {
            const translated = spec.promptTranslations[q.id]?.trim();
            return (
              <li key={q.id} className="space-y-1">
                <p className="font-medium">
                  {i + 1}.{" "}
                  {translated ? (
                    <span lang={lang} dir="auto">
                      {translated}{" "}
                    </span>
                  ) : null}
                  <span className={translated ? "text-sm font-normal" : undefined}>{q.prompt}</span>
                </p>
                {q.subject ? <p className="pl-5 font-semibold">“{q.subject}”</p> : null}
                {q.kind === "yesno" ? (
                  <p className="pl-5">Yes &nbsp;&nbsp;/&nbsp;&nbsp; No &nbsp;&nbsp;/&nbsp;&nbsp; Not sure</p>
                ) : (
                  <div aria-hidden className="space-y-6 pt-4 pl-5">
                    <div className="border-b border-border" />
                    <div className="border-b border-border" />
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </article>
    </div>
  );
}
