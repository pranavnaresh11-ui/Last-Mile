"use client";

import Link from "next/link";
import { useState } from "react";
import { Download, Printer } from "lucide-react";
import { COPY } from "@/contracts";
import { EmptyState } from "@/components/common/EmptyState";
import { LimitationNote } from "@/components/common/LimitationNote";
import { ModelName } from "@/components/common/ModelName";
import { StatusPill } from "@/components/common/StatusPill";
import { CheckRows } from "@/features/verification/CheckRows";
import { cn } from "cn";
import {
  buildMarkdown,
  HASH_WORD,
  MAX_FILE_BYTES,
  MODEL_CHECK_NOTE,
  NOT_TRACKED_NOTE,
  parseRecordFile,
  reportFilename,
  sortRecords,
  statusCounts,
  statusLine,
  summarize,
  TOKEN_NOTE,
  type LoadedRecord,
  type LoadError,
} from "./logic";

const btn = "inline-flex h-9 items-center gap-2 rounded-md border border-border px-3 text-sm hover:bg-accent disabled:opacity-50";

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/markdown;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export function ReportView() {
  const [records, setRecords] = useState<LoadedRecord[]>([]);
  const [errors, setErrors] = useState<LoadError[]>([]);
  const [busy, setBusy] = useState(false);

  const onFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setBusy(true);
    const nextRecords: LoadedRecord[] = [];
    const nextErrors: LoadError[] = [];
    for (const f of Array.from(files)) {
      if (f.size > MAX_FILE_BYTES) {
        nextErrors.push({ sourceName: f.name, message: "File is too large to be a verification record." });
        continue;
      }
      const r = parseRecordFile(f.name, await f.text());
      nextRecords.push(...r.records);
      nextErrors.push(...r.errors);
    }
    setRecords((rs) => [...rs, ...nextRecords]);
    setErrors((es) => [...es, ...nextErrors]);
    setBusy(false);
  };

  const clear = () => {
    setRecords([]);
    setErrors([]);
  };

  const s = summarize(records);
  const sorted = sortRecords(records);

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold">After-action report</h1>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Load the verification records you downloaded when exporting drafts (&ldquo;Download verification record (.json)&rdquo;). This page builds a printable report of what was prepared, which checks passed, failed or could not
          run, which models were used, and when.
        </p>
        <LimitationNote>Files are read in this browser only. Nothing is uploaded or stored on a server, and the report is gone when you close the tab.</LimitationNote>
      </header>

      <section aria-labelledby="load-h" className="space-y-3 rounded-lg border border-border bg-card p-4 print:hidden">
        <h2 id="load-h" className="text-base font-semibold">1. Load verification records</h2>
        <div className="flex flex-wrap items-center gap-3">
          <label className="space-y-1 text-sm">
            <span className="block">Verification record files (.json)</span>
            <input
              type="file"
              accept=".json,application/json"
              multiple
              disabled={busy}
              onChange={(e) => {
                void onFiles(e.target.files);
                e.target.value = "";
              }}
              className="block text-sm file:mr-3 file:h-8 file:rounded-md file:border file:border-border file:bg-background file:px-3 file:text-sm"
            />
          </label>
          <button type="button" className={btn} onClick={clear} disabled={records.length === 0 && errors.length === 0}>
            Clear
          </button>
        </div>
        {errors.length > 0 ? (
          <ul role="alert" className="space-y-1 rounded-md border border-lm-severity/50 bg-lm-severity/5 p-3 text-sm">
            {errors.map((e, i) => (
              <li key={`${e.sourceName}-${i}`}>
                <span className="font-medium">{e.sourceName}:</span> {e.message}
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      {records.length === 0 ? (
        <EmptyState title="No records loaded yet">
          Export a checked draft from an alert&rsquo;s studio page, download its verification record, then load it here. Simulation drafts from Preparedness Mode cannot be exported, so they have no records.{" "}
          <Link href="/incidents" className="text-lm-accent underline underline-offset-2">
            Go to incidents
          </Link>
        </EmptyState>
      ) : (
        <>
          <div className="flex flex-wrap gap-3 print:hidden">
            <button type="button" className={btn} onClick={() => window.print()}>
              <Printer aria-hidden className="size-4" /> Print report
            </button>
            <button
              type="button"
              className={btn}
              onClick={() => {
                const at = new Date().toISOString();
                download(reportFilename(at), buildMarkdown(records, at));
              }}
            >
              <Download aria-hidden className="size-4" /> Download as Markdown
            </button>
          </div>

          <section aria-labelledby="sum-h" className="space-y-3 rounded-lg border border-border bg-card p-4">
            <h2 id="sum-h" className="text-base font-semibold">Summary</h2>
            <p className="text-sm">{COPY.neverSends}</p>
            <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
              <Row k="Records">{s.records}</Row>
              <Row k="Gate status">
                {COPY.statusLabels.passed_automated}: {s.byStatus.passed_automated}; {COPY.statusLabels.failed}: {s.byStatus.failed}; {COPY.statusLabels.needs_human}: {s.byStatus.needs_human}; not counted (sample data or edited text): {s.statusNotCounted}
              </Row>
              <Row k="Alerts">{s.alerts.join(", ") || "none recorded"}</Row>
              <Row k="Languages and channels">
                {s.languages.join(", ") || "none"} · {s.channels.join(", ") || "none"}
              </Row>
              <Row k="First checked">{s.firstCheckedAt ?? "unknown"}</Row>
              <Row k="Last exported">{s.lastExportedAt ?? "unknown"}</Row>
              <Row k="Checks in the records">
                {s.checks.total} total: {s.checks.passed} passed, {s.checks.failed} failed, {s.checks.warned} warnings, {s.checks.couldNotRun} could not run, {s.checks.skipped} skipped
              </Row>
              <Row k="Text hash re-computed">
                {s.hashMatches} match, {s.hashMismatches} do not match, {s.sampleRecords} sample data
              </Row>
              <Row k="Models named">{s.models.join(", ") || "none recorded"}</Row>
            </dl>
            <LimitationNote>{TOKEN_NOTE}</LimitationNote>
            <LimitationNote>{MODEL_CHECK_NOTE}</LimitationNote>
            <LimitationNote>{NOT_TRACKED_NOTE}</LimitationNote>
          </section>

          <ol className="space-y-4">
            {sorted.map((r, i) => (
              <RecordCard key={`${r.sourceName}-${i}`} r={r} n={i + 1} />
            ))}
          </ol>
        </>
      )}
    </div>
  );
}

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{k}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function RecordCard({ r, n }: { r: LoadedRecord; n: number }) {
  const x = r.record;
  return (
    <li className="space-y-3 rounded-lg border border-border bg-card p-4 break-inside-avoid" data-record={r.sourceName}>
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-base font-semibold">
          {n}. {x.languageCode} · {x.channel} · {x.alertId ?? "no alert"}
        </h2>
        {statusCounts(r) ? (
          <StatusPill status={x.gateStatus} />
        ) : (
          <span className="rounded-md border border-lm-neutral/60 bg-lm-neutral/15 px-2.5 py-1 text-sm font-semibold">{statusLine(r)}</span>
        )}
      </div>
      <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        <Row k="File">{r.sourceName}</Row>
        <Row k="Alert version">{x.alertVersion ?? "none"}</Row>
        <Row k="Alert status at export">
          {x.currency.status}: {x.currency.reason}
        </Row>
        <Row k="Reviewer">
          {x.reviewer.decision}
          {x.reviewer.note ? `, note: "${x.reviewer.note}"` : ""}
        </Row>
        <Row k="Checked">{x.checkedAt}</Row>
        <Row k="Exported">{x.exportedAt}</Row>
        <Row k="Models">
          writer <ModelName id={x.modelIds.generator} />; checker <ModelName id={x.modelIds.verifier} />; fact extractor <ModelName id={x.modelIds.extractor} />
        </Row>
        <Row k="Text hash">
          <span className={cn(r.hash === "match" ? "text-lm-pass" : "text-lm-severity", "font-medium")}>{HASH_WORD[r.hash]}</span>
          <span className="block font-mono text-xs break-all text-muted-foreground">{x.textHash}</span>
        </Row>
      </dl>
      <div className="space-y-1">
        <p className="text-xs font-medium text-muted-foreground uppercase">Prepared text</p>
        <p lang={x.languageCode} className="rounded-md border border-border bg-background p-3 text-sm whitespace-pre-wrap">
          {x.text}
        </p>
      </div>
      {statusCounts(r) ? (
        <CheckRows checks={x.checks} compact />
      ) : (
        <details className="text-sm">
          <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Check rows as written in the file (not counted as a result)</summary>
          <div className="mt-2">
            <CheckRows checks={x.checks} compact />
          </div>
        </details>
      )}
    </li>
  );
}
