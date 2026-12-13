"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Copy, Download, ExternalLink, Printer, Upload } from "lucide-react";
import { LimitationNote } from "@/components/common/LimitationNote";
import { StatusPill } from "@/components/common/StatusPill";
import { ReaderForm } from "./ReaderForm";
import { ResultsPanel } from "./ResultsPanel";
import { TOPIC_LABEL } from "./questions";
import { mergeFiles, safeFilePart } from "./score";
import { buildTest, fragmentFor, makeSpec, parseFactsInput, parseLoadInput, type LoadedTranslation } from "./spec";
import { EMPTY_SESSION, HANDOFF_KEY, readHandoff, readSession, writeSession } from "./storage";
import type { SavedSession } from "./schema";
import { btn, btnPrimary, downloadFile, field, languageName, MessageText, Panel } from "./ui";

type Pending = { loaded: LoadedTranslation; note: string | null } | null;

function initialPending(): { pending: Pending; error: string | null } {
  if (new URLSearchParams(window.location.search).get("from") !== "studio") return { pending: null, error: null };
  const json = readHandoff(window.sessionStorage);
  if (!json) return { pending: null, error: "Nothing was handed over from the Studio in this tab. Load a file instead." };
  const r = parseLoadInput(json, "studio");
  if (!r.ok) return { pending: null, error: r.error };
  if (r.kind === "spec") return { pending: null, error: null };
  return { pending: { loaded: r.loaded, note: "Loaded from the Translation Studio." }, error: null };
}

function parseJsonText(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

export default function CoordinatorView() {
  const [session, setSession] = useState<SavedSession>(() => readSession(window.localStorage));
  const [{ pending: firstPending, error: firstError }] = useState(initialPending);
  const [pending, setPending] = useState<Pending>(firstPending);
  const [loadError, setLoadError] = useState<string | null>(firstError);
  const [pasted, setPasted] = useState("");
  const [factsText, setFactsText] = useState("");
  const [factsError, setFactsError] = useState<string | null>(null);
  const [paperOpen, setPaperOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => writeSession(window.localStorage, session), [session]);

  const test = useMemo(() => (session.spec ? buildTest(session.spec) : null), [session.spec]);
  const locked = session.submissions.length > 0;
  const link = test ? `${window.location.origin}/readback/take${fragmentFor(test.spec)}` : "";
  const sheet = test ? `/readback/sheet${fragmentFor(test.spec)}` : "";

  const load = (json: unknown) => {
    setNotice(null);
    if (json === undefined) {
      setLoadError("That is not valid JSON.");
      return;
    }
    const r = parseLoadInput(json);
    if (!r.ok) {
      setLoadError(r.error);
      return;
    }
    setLoadError(null);
    if (r.kind === "spec") {
      setPending(null);
      setSession({ ...EMPTY_SESSION, spec: r.spec });
      setNotice("Saved reader test opened. Answers collected before are not included; import them below.");
      return;
    }
    setFactsText("");
    setFactsError(null);
    setPending({ loaded: r.loaded, note: null });
  };

  const addFacts = () => {
    if (!pending) return;
    const r = parseFactsInput(parseJsonText(factsText), pending.loaded.alertId);
    if (!r.ok) {
      setFactsError(r.error);
      return;
    }
    setFactsError(null);
    setPending({ ...pending, loaded: { ...pending.loaded, facts: r.facts } });
  };

  const build = () => {
    if (!pending?.loaded.facts) return;
    setSession({ ...EMPTY_SESSION, spec: makeSpec(pending.loaded, pending.loaded.facts) });
    setPending(null);
    setPaperOpen(false);
    window.sessionStorage.removeItem(HANDOFF_KEY);
    setNotice("Comprehension test built from the source facts.");
  };

  const setTranslation = (qid: string, value: string) => {
    if (!session.spec || locked) return;
    const next = { ...session.spec.promptTranslations };
    if (value) next[qid] = value.slice(0, 500);
    else delete next[qid];
    setSession({ ...session, spec: { ...session.spec, promptTranslations: next } });
  };

  const pendingQuestions = pending?.loaded.facts ? buildTest(makeSpec(pending.loaded, pending.loaded.facts)).questions.length : 0;

  return (
    <div className="space-y-6">
      {notice ? (
        <p aria-live="polite" className="text-sm text-muted-foreground">
          {notice}
        </p>
      ) : null}

      <Panel id="rb-load" title="1. Load a checked translation">
        <p className="text-sm text-muted-foreground">
          Use the verification record (.json) from the export panel, a gate or compose result, or a saved reader test.
          From the Translation Studio, use “Test with native readers” after a check.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <label className={btn}>
            <Upload aria-hidden className="size-4" /> Choose a .json file
            <input
              type="file"
              accept="application/json,.json"
              className="sr-only"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) load(parseJsonText(await f.text()));
              }}
            />
          </label>
        </div>
        <label className="block space-y-1 text-sm">
          <span className="font-medium">Or paste the JSON</span>
          <textarea value={pasted} onChange={(e) => setPasted(e.target.value)} rows={4} className={`${field} font-mono text-xs`} />
        </label>
        <button type="button" className={btn} disabled={!pasted.trim()} onClick={() => load(parseJsonText(pasted))}>
          Load pasted JSON
        </button>
        {loadError ? (
          <p role="alert" className="text-sm text-lm-severity">
            {loadError}
          </p>
        ) : null}

        {pending ? (
          <div className="space-y-3 rounded-md border border-border p-3" data-testid="pending-translation">
            {pending.note ? <p className="text-sm text-muted-foreground">{pending.note}</p> : null}
            <p className="text-sm">
              {languageName(pending.loaded.languageCode)} · {pending.loaded.format ?? "format not recorded"}
              {pending.loaded.alertId ? ` · alert ${pending.loaded.alertId}` : ""}
            </p>
            <MessageText text={pending.loaded.text} lang={pending.loaded.languageCode} />
            {pending.loaded.facts ? (
              <p className="text-sm">
                Source facts found: {pendingQuestions} question{pendingQuestions === 1 ? "" : "s"} can be made from them.
              </p>
            ) : (
              <div className="space-y-2">
                <LimitationNote>
                  A verification record does not include the source facts the questions are built from. Paste the
                  “sourceFacts” object, or the gate or compose result for this same text.
                </LimitationNote>
                <label className="block space-y-1 text-sm">
                  <span className="font-medium">Source facts (JSON)</span>
                  <textarea value={factsText} onChange={(e) => setFactsText(e.target.value)} rows={4} className={`${field} font-mono text-xs`} />
                </label>
                <button type="button" className={btn} disabled={!factsText.trim()} onClick={addFacts}>
                  Add source facts
                </button>
                {factsError ? (
                  <p role="alert" className="text-sm text-lm-severity">
                    {factsError}
                  </p>
                ) : null}
              </div>
            )}
            <button type="button" className={btnPrimary} disabled={!pending.loaded.facts || pendingQuestions === 0} onClick={build}>
              {locked
                ? `Replace the current test (clears ${session.submissions.length} reader answer file${session.submissions.length === 1 ? "" : "s"})`
                : "Build comprehension test"}
            </button>
          </div>
        ) : null}
      </Panel>

      {test ? (
        <>
          <Panel id="rb-test" title="2. The comprehension test">
            <div className="flex flex-wrap items-center gap-3 text-sm">
              {test.spec.gateStatus ? <StatusPill status={test.spec.gateStatus} /> : null}
              <span className="text-muted-foreground">
                {languageName(test.spec.languageCode)}
                {test.spec.alertId ? ` · alert ${test.spec.alertId}` : ""}
                {test.spec.textHash ? ` · text hash ${test.spec.textHash.slice(0, 12)}` : ""} · test{" "}
                <span className="tabular" data-testid="test-id">
                  {test.testId}
                </span>
              </span>
            </div>
            <LimitationNote>
              The status is the one recorded in the loaded file; this page does not re-run the checks.
              {test.spec.gateStatus && test.spec.gateStatus !== "passed_automated"
                ? " This text did not pass the automated checks. You can still test how readers understand it, but it should not be relayed."
                : ""}
            </LimitationNote>
            <MessageText text={test.spec.text} lang={test.spec.languageCode} />
            <p className="text-sm text-muted-foreground">
              Questions are built only from the source facts: what (hazard), where (places), when (times) and every
              instruction, including every “do not”. The fact record has no sender, so there is no “who sent it”
              question. Yes/no answers are scored automatically. Written answers count as a match automatically only
              when they contain the place name or the time digits exactly; anything else waits for your review.
            </p>
            {locked ? (
              <LimitationNote>Wording is locked because answers have been collected for this exact test.</LimitationNote>
            ) : null}
            <ol className="space-y-3">
              {test.questions.map((q, i) => (
                <li key={q.id} className="space-y-1 rounded-md border border-border p-3 text-sm">
                  <p className="text-xs text-muted-foreground">
                    {i + 1}. {TOPIC_LABEL[q.topic]} · {q.kind === "yesno" ? "yes / no" : "written answer"}
                  </p>
                  <p className="font-medium">
                    {q.prompt}
                    {q.subject ? ` “${q.subject}”` : ""}
                  </p>
                  <p>
                    <span className="text-muted-foreground">Source fact:</span> {q.expectedFact}
                    {q.expectedChoice ? ` (expected answer: ${q.expectedChoice === "yes" ? "Yes" : "No"})` : ""}
                  </p>
                  <label className="block space-y-1">
                    <span className="text-xs text-muted-foreground">
                      Question in {languageName(test.spec.languageCode)} (optional, typed by a bilingual person; never machine-made)
                    </span>
                    <input
                      lang={test.spec.languageCode}
                      dir="auto"
                      value={test.spec.promptTranslations[q.id] ?? ""}
                      onChange={(e) => setTranslation(q.id, e.target.value)}
                      disabled={locked}
                      maxLength={500}
                      className={field}
                    />
                  </label>
                </li>
              ))}
            </ol>
          </Panel>

          <Panel id="rb-share" title="3. Share with readers">
            <label className="block space-y-1 text-sm">
              <span className="font-medium">Reader link</span>
              <input readOnly value={link} onFocus={(e) => e.target.select()} className={`${field} font-mono text-xs`} />
            </label>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={btn} onClick={() => void navigator.clipboard?.writeText(link).then(() => setCopied(true))}>
                {copied ? <Check aria-hidden className="size-4" /> : <Copy aria-hidden className="size-4" />}
                {copied ? "Copied" : "Copy link"}
              </button>
              <a href={link} target="_blank" rel="noreferrer" className={btn}>
                <ExternalLink aria-hidden className="size-4" /> Open reader page
              </a>
              <a href={sheet} target="_blank" rel="noreferrer" className={btn}>
                <Printer aria-hidden className="size-4" /> Printable sheet
              </a>
              <button
                type="button"
                className={btn}
                onClick={() => downloadFile(`lastmile-readback-test-${safeFilePart(test.testId)}.json`, JSON.stringify(test.spec, null, 2))}
              >
                <Download aria-hidden className="size-4" /> Download test (.json)
              </button>
              <button type="button" className={btn} aria-expanded={paperOpen} onClick={() => setPaperOpen((o) => !o)}>
                Enter answers from a paper sheet
              </button>
            </div>
            <LimitationNote>
              The test travels inside the link after the “#”, which browsers do not send to the server. Anyone with the
              link can read the message and the questions. Readers send their answer file back to you themselves (by
              email or chat); there is no server collection yet.
            </LimitationNote>
            {paperOpen ? (
              <div className="rounded-md border border-border p-3">
                <ReaderForm
                  test={test}
                  entryMode="paper"
                  submitLabel="Add these paper answers"
                  onSubmit={(file) => {
                    const r = mergeFiles(test.testId, session, [{ name: "paper sheet", json: file }]);
                    setSession({ ...session, submissions: r.submissions, marks: r.marks });
                    setPaperOpen(false);
                    setNotice("Paper answers added to the results.");
                  }}
                />
              </div>
            ) : null}
          </Panel>

          <ResultsPanel test={test} session={session} setSession={setSession} />
        </>
      ) : (
        <Panel id="rb-results-empty" title="Results">
          <p className="text-2xl font-semibold tabular" data-testid="reader-count">
            0 readers so far
          </p>
          <p className="text-sm text-muted-foreground">Load a checked translation and build a test first.</p>
        </Panel>
      )}
    </div>
  );
}
