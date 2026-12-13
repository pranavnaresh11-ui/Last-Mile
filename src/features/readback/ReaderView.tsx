"use client";

import { useState } from "react";
import { Check, Copy, Download } from "lucide-react";
import { ErrorState } from "@/components/common/ErrorState";
import { LimitationNote } from "@/components/common/LimitationNote";
import { ReaderForm } from "./ReaderForm";
import { safeFilePart } from "./score";
import { buildTest, decodeFragment } from "./spec";
import type { AnswerFile } from "./schema";
import { btn, btnPrimary, downloadFile } from "./ui";

export function answerFilename(f: AnswerFile): string {
  const who = f.readerCode ? safeFilePart(f.readerCode) : f.submissionId.slice(0, 8);
  return `lastmile-readback-answers-${f.testId}-${who}.json`;
}

/** Reader page: the test comes from the link's #fragment (never sent to the server); answers leave as a file. */
export default function ReaderView() {
  const [decoded] = useState(() => decodeFragment(window.location.hash));
  const [file, setFile] = useState<AnswerFile | null>(null);
  const [copied, setCopied] = useState(false);

  if (!decoded.ok) return <ErrorState error={new Error(decoded.error)} title="This test link cannot be opened" />;
  const test = buildTest(decoded.spec);
  const json = file ? JSON.stringify(file, null, 2) : "";

  if (file) {
    return (
      <div className="space-y-4" aria-live="polite">
        <p className="text-lg font-semibold">Thank you. Your answers are ready.</p>
        <p className="text-sm">
          They have <strong>not</strong> been sent anywhere. Download the file (or copy the text) and send it back to the
          person who gave you this link.
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btnPrimary} onClick={() => downloadFile(answerFilename(file), json)}>
            <Download aria-hidden className="size-4" /> Download my answers (.json)
          </button>
          <button
            type="button"
            className={btn}
            onClick={() => void navigator.clipboard?.writeText(json).then(() => setCopied(true))}
          >
            {copied ? <Check aria-hidden className="size-4" /> : <Copy aria-hidden className="size-4" />}
            {copied ? "Copied" : "Copy answers as text"}
          </button>
        </div>
        <details className="text-sm">
          <summary className="cursor-pointer text-muted-foreground">Show the answer file</summary>
          <pre data-testid="answer-json" className="mt-2 max-h-80 overflow-auto rounded-md border border-border bg-background p-3 font-mono text-xs whitespace-pre-wrap">
            {json}
          </pre>
        </details>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-sm">
        Read the message below the way you would if it arrived on your phone, then answer the questions. There are no
        trick questions. If you are not sure, choose “Not sure”.
      </p>
      <LimitationNote>
        Nothing you type is sent to or stored on a server. At the end you download a small file and send it back
        yourself. The questions are written in English from the original alert
        {Object.keys(test.spec.promptTranslations).length ? ", with translations typed by the coordinator" : ""}.
      </LimitationNote>
      <p className="text-xs text-muted-foreground tabular">Test {test.testId}</p>
      <ReaderForm test={test} entryMode="reader" onSubmit={setFile} submitLabel="Finish and get my answer file" />
    </div>
  );
}
