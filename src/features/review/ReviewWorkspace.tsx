"use client";

import { useId, useMemo, useRef, useState } from "react";
import { Download, MessageSquare, Upload } from "lucide-react";
import { COPY } from "@/contracts";
import { LimitationNote } from "@/components/common/LimitationNote";
import { ModelName } from "@/components/common/ModelName";
import { downloadJson } from "@/features/memory/browserStore";
import { formatLabel } from "@/features/memory/MemoryPanel";
import { cn } from "cn";
import {
  ACTION_LABEL,
  addComment,
  addTrailEntry,
  commentsFor,
  COMMENT_MAX,
  GATE_FIRST_LABEL,
  mergeReviews,
  NO_ACCOUNTS_LABEL,
  parseReviewFile,
  reviewFilename,
  reviewSummary,
  ROLE_ACTIONS,
  ROLE_LABEL,
  RoleSchema,
  textMatchesHash,
  type Action,
  type ReviewComment,
  type ReviewFile,
} from "./logic";
import { completeIdentity, useIdentity } from "./useReview";

const STATUS_WORD = { pass: "Pass", fail: "Fail", warn: "Warning", skip: "Skipped" } as const;

function when(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString();
}

function Who({ c }: { c: Pick<ReviewComment, "author"> }) {
  return (
    <span className="font-medium">
      {c.author.name} <span className="font-normal text-muted-foreground">({ROLE_LABEL[c.author.role]}{c.author.agency ? `, ${c.author.agency}` : ""})</span>
    </span>
  );
}

function CommentList({ comments, currentHash }: { comments: ReviewComment[]; currentHash: string }) {
  if (comments.length === 0) return null;
  return (
    <ul className="mt-2 space-y-1 border-l-2 border-border pl-3">
      {comments.map((c) => (
        <li key={c.id} className="text-sm">
          <p className="text-xs">
            <Who c={c} /> · <span className="text-muted-foreground">{when(c.at)}</span>
            {c.textHash !== currentHash ? <span className="ml-1 text-lm-warning">on earlier text ({c.textHash.slice(0, 8)})</span> : null}
          </p>
          <p className="whitespace-pre-wrap">{c.body}</p>
        </li>
      ))}
    </ul>
  );
}

function CommentForm({ label, onSubmit }: { label: string; onSubmit: (body: string) => string | null }) {
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  return (
    <form
      className="mt-2 space-y-1"
      onSubmit={(e) => {
        e.preventDefault();
        const err = onSubmit(body);
        setError(err);
        if (!err) setBody("");
      }}
    >
      <label htmlFor={id} className="block text-xs font-medium">
        {label}
      </label>
      <textarea id={id} value={body} maxLength={COMMENT_MAX} rows={2} onChange={(e) => setBody(e.target.value)} className="block w-full rounded-md border border-border bg-background p-2 text-sm" />
      <div className="flex items-center gap-2">
        <button type="submit" className="inline-flex h-8 items-center rounded-md border border-border px-3 text-sm hover:bg-muted">
          Add comment
        </button>
        {error ? (
          <span role="alert" className="text-xs text-lm-severity">
            {error}
          </span>
        ) : null}
      </div>
    </form>
  );
}

/**
 * The review of one checked text: who is reviewing, comments per check row, the review and approval trail,
 * and the review file to pass between agencies. `fromFile` marks a file opened on the Review page, whose
 * contents are shown as written in the file (not re-checked).
 */
export function ReviewWorkspace({ file, onChange, fromFile }: { file: ReviewFile; onChange: (next: ReviewFile) => boolean; fromFile: boolean }) {
  const [draft, setIdentity] = useIdentity();
  const me = completeIdentity(draft);
  const [openRow, setOpenRow] = useState<string | null>(null);
  const allowed = ROLE_ACTIONS[draft.role];
  const [action, setAction] = useState<Action>(allowed[0]!);
  const effectiveAction = allowed.includes(action) ? action : allowed[0]!;
  const [note, setNote] = useState("");
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const ids = { name: useId(), agency: useId(), role: useId(), action: useId(), note: useId() };

  const s = file.subject;
  const summary = reviewSummary(file);
  const hashOk = useMemo(() => textMatchesHash(s), [s]);
  const now = () => new Date().toISOString();

  const save = (next: ReviewFile): string | null => (onChange(next) ? null : "This browser refused to store the review (storage is full or blocked).");

  const comment = (checkId: string | null) => (body: string) => {
    if (!me) return "Enter your name and role first.";
    const r = addComment(file, me, checkId, body, now());
    return r.ok ? save(r.file) : r.error;
  };

  const record = () => {
    if (!me) return setMessage({ tone: "error", text: "Enter your name and role first." });
    const r = addTrailEntry(file, me, effectiveAction, note, now());
    if (!r.ok) return setMessage({ tone: "error", text: r.error });
    const err = save(r.file);
    setMessage(err ? { tone: "error", text: err } : { tone: "ok", text: `Recorded: ${ACTION_LABEL[effectiveAction]}.` });
    if (!err) setNote("");
  };

  const onImport = async (f: File | undefined) => {
    if (!f) return;
    const parsed = parseReviewFile(await f.text());
    if (fileRef.current) fileRef.current.value = "";
    if (!parsed.ok) return setMessage({ tone: "error", text: parsed.error });
    const merged = mergeReviews(file, parsed.file, now());
    if (!merged.ok) return setMessage({ tone: "error", text: merged.error });
    const err = save(merged.file);
    setMessage(err ? { tone: "error", text: err } : { tone: "ok", text: "Merged the comments and trail from that review file." });
  };

  return (
    <div className="space-y-4">
      <p className="rounded-md border border-lm-warning/60 px-3 py-2 text-sm font-medium text-lm-warning" data-testid="no-accounts">
        {NO_ACCOUNTS_LABEL} Names, roles and agencies are typed in by each person and are not verified.
      </p>
      <p className="text-sm" data-testid="gate-first">
        {GATE_FIRST_LABEL}
      </p>

      {/* Identity */}
      <fieldset className="grid gap-3 rounded-md border border-border p-3 sm:grid-cols-3">
        <legend className="px-1 text-sm font-medium">You (stored in this browser only)</legend>
        <div className="space-y-1 text-sm">
          <label htmlFor={ids.name} className="block font-medium">Your name</label>
          <input id={ids.name} value={draft.name} maxLength={80} onChange={(e) => setIdentity({ ...draft, name: e.target.value })} className="h-9 w-full rounded-md border border-border bg-background px-2" />
        </div>
        <div className="space-y-1 text-sm">
          <label htmlFor={ids.role} className="block font-medium">Your role</label>
          <select
            id={ids.role}
            value={draft.role}
            onChange={(e) => setIdentity({ ...draft, role: RoleSchema.parse(e.target.value) })}
            className="h-9 w-full rounded-md border border-border bg-background px-2"
          >
            {RoleSchema.options.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABEL[r]}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1 text-sm">
          <label htmlFor={ids.agency} className="block font-medium">Agency (optional)</label>
          <input id={ids.agency} value={draft.agency} maxLength={120} onChange={(e) => setIdentity({ ...draft, agency: e.target.value })} className="h-9 w-full rounded-md border border-border bg-background px-2" />
        </div>
      </fieldset>

      {/* Subject */}
      <div className="space-y-2 rounded-md border border-border p-3 text-sm">
        <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span>{s.languageCode}</span>
          <span>{formatLabel(s.format)}</span>
          {s.alertId ? <span>alert {s.alertId}</span> : null}
          <span className="tabular">hash {s.textHash.slice(0, 12)}</span>
          <span>checked {when(s.checkedAt)}</span>
          {s.precomputed ? <span>precomputed demo result</span> : null}
        </p>
        <p lang={s.languageCode} className="whitespace-pre-wrap text-base">
          {s.text}
        </p>
        <p className="text-xs">
          {fromFile ? "Server result written in this file" : "Server result"}: <span className="font-medium">{COPY.statusLabels[s.gateStatus]}</span>
          {fromFile ? " (not re-checked here; the file is not signed)" : ""} · writer <ModelName id={s.modelIds.generator} /> · checker{" "}
          <ModelName id={s.modelIds.verifier} />
        </p>
        <p className={cn("text-xs", hashOk ? "text-muted-foreground" : "font-medium text-lm-severity")} data-testid="hash-check">
          {hashOk ? "The text matches its recorded hash." : "The text does not match its recorded hash: it was changed after the check. Treat this file as unchecked."}
        </p>
      </div>

      {/* Check rows with comments */}
      <section aria-labelledby="rv-rows-h" className="space-y-2">
        <h3 id="rv-rows-h" className="text-sm font-semibold">
          Check rows and comments
        </h3>
        <ul className="divide-y divide-border rounded-md border border-border">
          {s.checks.map((c) => {
            const list = commentsFor(file, c.id);
            const open = openRow === c.id;
            return (
              <li key={c.id} className="px-3 py-2 text-sm" data-check-id={c.id}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="min-w-0 flex-1">
                    <span id={`rv-row-${c.id}`} className="font-medium">{c.label}</span> <span className="text-xs font-semibold text-muted-foreground">{STATUS_WORD[c.status]}</span>
                    <span className="block text-muted-foreground">{c.reason}</span>
                  </p>
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-describedby={`rv-row-${c.id}`}
                    onClick={() => setOpenRow(open ? null : c.id)}
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-border px-2 text-xs hover:bg-muted"
                  >
                    <MessageSquare aria-hidden className="size-3.5" /> Comments ({list.length})
                  </button>
                </div>
                <CommentList comments={list} currentHash={s.textHash} />
                {open ? <CommentForm label="Your comment on this check row" onSubmit={comment(c.id)} /> : null}
              </li>
            );
          })}
        </ul>
        <div className="rounded-md border border-border px-3 py-2">
          <p className="text-sm font-medium">Comments on the whole text</p>
          <CommentList comments={commentsFor(file, null)} currentHash={s.textHash} />
          <CommentForm label="Your comment on the whole text" onSubmit={comment(null)} />
        </div>
      </section>

      {/* Trail */}
      <section aria-labelledby="rv-trail-h" className="space-y-2">
        <h3 id="rv-trail-h" className="text-sm font-semibold">
          Review and approval trail
        </h3>
        <p className="text-sm" data-testid="review-summary" aria-live="polite">
          <span className="font-medium">Current text:</span> {summary.text}.
        </p>
        {file.trail.length > 0 ? (
          <ol className="space-y-1 rounded-md border border-border p-3 text-sm">
            {file.trail.map((t) => (
              <li key={t.id}>
                <span className="font-medium">{ACTION_LABEL[t.action]}</span> · <Who c={t} /> · <span className="text-muted-foreground">{when(t.at)}</span>
                {t.textHash !== s.textHash ? <span className="ml-1 text-xs text-lm-warning">on earlier text ({t.textHash.slice(0, 8)})</span> : null}
                {t.note ? <span className="block text-muted-foreground">{t.note}</span> : null}
              </li>
            ))}
          </ol>
        ) : null}
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1 text-sm">
            <label htmlFor={ids.action} className="block font-medium">Decision to record ({ROLE_LABEL[draft.role].toLowerCase()})</label>
            <select id={ids.action} value={effectiveAction} onChange={(e) => setAction(e.target.value as Action)} className="h-9 rounded-md border border-border bg-background px-2">
              {allowed.map((a) => (
                <option key={a} value={a}>
                  {ACTION_LABEL[a]}
                </option>
              ))}
            </select>
          </div>
          <div className="min-w-48 flex-1 space-y-1 text-sm">
            <label htmlFor={ids.note} className="block font-medium">Note</label>
            <input id={ids.note} value={note} maxLength={COMMENT_MAX} onChange={(e) => setNote(e.target.value)} className="h-9 w-full rounded-md border border-border bg-background px-2" />
          </div>
          <button type="button" onClick={record} className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground">
            Record
          </button>
        </div>
        <div aria-live="polite">
          {message ? (
            <p role={message.tone === "error" ? "alert" : undefined} className={message.tone === "error" ? "text-sm text-lm-severity" : "text-sm"}>
              {message.text}
            </p>
          ) : null}
        </div>
      </section>

      {/* Export record */}
      <section aria-labelledby="rv-rec-h" className="space-y-1">
        <h3 id="rv-rec-h" className="text-sm font-semibold">
          Export record
        </h3>
        {file.exportRecord ? (
          <p className="text-sm" data-testid="record-attached">
            The server&apos;s verification record from the export on {when(file.exportRecord.exportedAt)} is attached to this review file (reviewer decision sent with
            it: {file.exportRecord.reviewer.decision}).
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">
            No export record yet. One is attached when this exact text is exported from the Translation Studio, which needs a server pass.
          </p>
        )}
      </section>

      {/* File */}
      <section aria-label="Review file" className="flex flex-wrap items-center gap-3 border-t border-border pt-3">
        <button
          type="button"
          onClick={() => downloadJson(reviewFilename(s), file)}
          className="inline-flex h-9 items-center gap-2 rounded-md border border-border px-3 text-sm"
        >
          <Download aria-hidden className="size-4" /> Download review file (.json)
        </button>
        <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border border-border px-3 text-sm">
          <Upload aria-hidden className="size-4" /> Merge another copy of this review
          <input ref={fileRef} type="file" accept="application/json,.json" className="sr-only" onChange={(e) => void onImport(e.target.files?.[0])} />
        </label>
      </section>
      <LimitationNote>
        The review file is a plain JSON file. Anyone can edit it, so the trail is a record of what people typed, not proof of who they are.
      </LimitationNote>
    </div>
  );
}
