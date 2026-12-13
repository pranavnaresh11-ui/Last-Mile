"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, Copy, Download, Loader2, Lock, PenTool } from "lucide-react";
import { COPY, type Format } from "@/contracts";
import { Avatar } from "@/components/common/Avatar";
import { DemoBadge } from "@/components/common/DemoBadge";
import { ErrorState } from "@/components/common/ErrorState";
import { Panel, PanelBody, PanelHeader } from "@/components/common/Panel";
import { StatusBadge, StatusIcon, type StatusKind } from "@/components/common/StatusBadge";
import { Timeline, type TimelineEntry } from "@/components/common/Timeline";
import { Button } from "@/components/ui/button";
import { DEMO_CURRENT_USER_ID, DEMO_MEMBERS, demoMember, demoRole } from "@/demo";
import { currencyBanner, exportFilename, exportView, type CurrencyTone } from "@/features/export/logic";
import { canExport, isEdited, isPlaceholderGate, passedWithoutToken, shortHash, type StudioState } from "@/features/studio/logic";
import { useAlertStatus, useExport } from "@/hooks/api";
import { routes } from "@/lib/routes";
import { useReviewStore } from "@/stores/messages";
import { useShellStore } from "@/stores/shell";
import { cn } from "cn";
import { formatEt } from "./logic";
import { EMPTY_REVIEW, NOTE_LIMIT, approvalNote, approvedFor, reviewView, type ReviewEvent, type ReviewView } from "./review";

const VIEW_META: Record<ReviewView, { status: StatusKind; word: string }> = {
  not_submitted: { status: "draft", word: "Not submitted" },
  stale: { status: "stale", word: "Out of date" },
  pending: { status: "pending", word: "Pending review" },
  approved: { status: "approved", word: "Approved" },
  rejected: { status: "rejected", word: "Rejected" },
  changes_requested: { status: "changes_requested", word: "Changes requested" },
};

const CURRENCY_TONE: Record<CurrencyTone, string> = {
  pass: "border-sage/40 text-sage",
  neutral: "border-hairline text-steel",
  warning: "border-hazard/40 text-hazard",
  severity: "border-crimson/45 text-crimson",
  simulation: "border-dashed border-steel/60 text-steel",
};

const EVENT_TITLE: Record<ReviewEvent["kind"], string> = {
  submitted: "Submitted for review",
  assigned: "Reviewer changed",
  note: "Note",
  approved: "Approved",
  rejected: "Rejected",
  changes_requested: "Changes requested",
};
const EVENT_STATUS: Partial<Record<ReviewEvent["kind"], StatusKind>> = {
  submitted: "pending",
  approved: "approved",
  rejected: "rejected",
  changes_requested: "changes_requested",
};

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

function Step({ n, title, status, word, children }: { n: number; title: string; status: StatusKind; word: string; children?: React.ReactNode }) {
  return (
    <li className="relative pb-4 pl-9 last:pb-0" data-step={n} data-step-status={status}>
      <span aria-hidden className="absolute top-0 left-0 flex size-6 items-center justify-center rounded-full border border-hairline bg-well font-mono text-[0.6875rem] text-steel">
        {n}
      </span>
      <span aria-hidden className="absolute top-7 bottom-1 left-[0.71875rem] w-px bg-hairline [li:last-child>&]:hidden" />
      <div className="flex min-h-6 flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
        <h3 className="text-[0.8125rem] font-medium text-ink">{title}</h3>
        <StatusBadge status={status} variant="inline">
          {word}
        </StatusBadge>
      </div>
      {children ? <div className="mt-2 space-y-3">{children}</div> : null}
    </li>
  );
}

/**
 * Review and export for one message. Export opens only when BOTH hold for the text on screen:
 * the server passed it and signed a token, and a person approved that exact version (same text hash).
 * Any edit changes the hash: the token is dropped and the approval no longer applies.
 *
 * Reviewers are sample people (DEMO DATA) and the review record lives in this browser: there are no accounts.
 * The export itself is the real server route, which re-checks the token, the text and whether the alert is current.
 */
export function ReviewPanel({
  messageId,
  alertId,
  languageCode,
  languageName,
  format,
  state,
  demo,
  className,
}: {
  /** Store key for this message (alert + language + format). */
  messageId: string;
  alertId: string;
  languageCode: string;
  languageName: string;
  format: Format;
  state: StudioState;
  demo: boolean;
  className?: string;
}) {
  const review = useReviewStore((s) => s.reviews[messageId]) ?? EMPTY_REVIEW;
  const act = useReviewStore((s) => s.act);
  const orgId = useShellStore((s) => s.orgId);
  const exp = useExport();

  const gate = state.gate;
  const real = gate !== null && !isPlaceholderGate(gate);
  const edited = isEdited(state);
  const exportable = canExport(state, format);
  const currentHash = exportable && gate ? gate.textHash : null;
  const view = reviewView(review, currentHash);
  const approved = approvedFor(review, currentHash);

  // Sample reviewers: people in the current sample organization who may review, readers of this language first.
  const reviewers = DEMO_MEMBERS.filter((m) => m.orgId === orgId && demoRole(m.role)?.permissions.reviewMessages).sort(
    (a, b) => Number(b.reviewLanguages.includes(languageCode)) - Number(a.reviewLanguages.includes(languageCode)),
  );
  const [pickedReviewer, setPickedReviewer] = useState<string | null>(null);
  const reviewerId = pickedReviewer ?? (view === "pending" || view === "approved" ? review.reviewerId : null) ?? reviewers[0]?.id ?? null;
  const reviewer = demoMember(view === "not_submitted" || view === "stale" ? reviewerId : review.reviewerId);

  const [note, setNote] = useState("");
  const [ticks, setTicks] = useState<boolean[]>(() => COPY.reviewerChecklist.map(() => false));
  const [simulateCancel, setSimulateCancel] = useState(false);
  const [copied, setCopied] = useState(false);
  const now = () => new Date().toISOString();

  const status = useAlertStatus(approved ? alertId : null, demo && simulateCancel ? "cancelled" : "none");
  const expView = exp.data ? exportView(exp.data) : null;
  const banner = exp.data ? currencyBanner(exp.data.currency) : status.data ? currencyBanner(status.data) : null;

  const submit = () => {
    if (!currentHash) return;
    act(messageId, { type: "submit", versionHash: currentHash, reviewerId, actorId: DEMO_CURRENT_USER_ID, at: now(), note });
    setNote("");
    setTicks(COPY.reviewerChecklist.map(() => false));
    exp.reset();
  };
  const decide = (decision: "approved" | "rejected" | "changes_requested") => {
    if (!currentHash) return;
    act(messageId, { type: "decide", decision, versionHash: currentHash, actorId: review.reviewerId ?? DEMO_CURRENT_USER_ID, at: now(), note });
    setNote("");
    exp.reset();
  };
  const addNote = () => {
    act(messageId, { type: "note", note, versionHash: real && !edited && gate ? gate.textHash : null, actorId: DEMO_CURRENT_USER_ID, at: now() });
    setNote("");
  };
  const prepare = () => {
    if (!approved || !gate?.token) return;
    setCopied(false);
    exp.mutate({
      candidateText: state.text,
      token: gate.token,
      channel: gate.format,
      reviewer: { decision: "approved", note: approvalNote(review).slice(0, 500) },
      demoSimulation: demo && simulateCancel ? "cancelled" : "none",
    });
  };

  const checksWord = !real ? "Not checked" : edited ? "Not checked (edited)" : COPY.statusLabels[gate.status];
  const checksStatus: StatusKind = !real || edited ? "not_checked" : gate.status === "passed_automated" ? "pass" : gate.status === "failed" ? "blocked" : "warn";
  const exportWord = expView?.kind === "ready" ? "Prepared" : approved ? "Ready to prepare" : "Locked";

  const noteBox = (label: string, hint?: string) => (
    <label className="block text-xs">
      <span className="font-medium text-ink">{label}</span> <span className="mono text-[0.6875rem] text-steel">{note.length}/{NOTE_LIMIT}</span>
      <textarea
        value={note}
        maxLength={NOTE_LIMIT}
        onChange={(e) => setNote(e.target.value)}
        rows={2}
        className="mt-1 block w-full rounded-lg border border-hairline bg-well px-2.5 py-1.5 text-[0.8125rem] leading-5 text-ink placeholder:text-steel"
        placeholder={hint}
      />
    </label>
  );

  const timeline: TimelineEntry[] = [...review.events].reverse().map((e) => {
    const actor = demoMember(e.actorId);
    const assigned = e.kind === "assigned" ? demoMember(e.note) : null;
    return {
      id: e.id,
      title: e.kind === "assigned" ? `Reviewer set to ${assigned?.name ?? "nobody"}` : EVENT_TITLE[e.kind],
      body: e.kind !== "assigned" && e.note ? <span className="whitespace-pre-wrap text-ink">{e.note}</span> : undefined,
      time: `${formatEt(e.at)}${e.versionHash ? ` · version ${shortHash(e.versionHash)}` : ""}`,
      dateTime: e.at,
      actor: actor?.name,
      status: EVENT_STATUS[e.kind],
    };
  });

  return (
    <Panel aria-labelledby="export-h" className={className}>
      <PanelHeader id="export-h" title="Review and export" description="A person approves the exact version that passed. Then the server prepares the draft." />
      <PanelBody>
        <ol className="list-none">
          <Step n={1} title="Automated checks" status={checksStatus} word={checksWord}>
            {real && !edited && gate ? (
              <p className="text-xs leading-[1.125rem] text-steel">
                Version <span className="mono text-[0.6875rem] text-ink">{shortHash(gate.textHash)}</span>, checked {formatEt(gate.checkedAt)}.
                {exportable ? " The server signed a token for this exact text." : ""}
              </p>
            ) : null}
            {passedWithoutToken(state) ? (
              <p className="text-xs leading-[1.125rem] text-hazard">This text passed, but this server issued no export token (its signing key is not set), so export stays closed.</p>
            ) : null}
          </Step>

          <Step n={2} title="Human review" status={VIEW_META[view].status} word={VIEW_META[view].word}>
            {!exportable ? (
              <p className="flex items-start gap-2 text-xs leading-[1.125rem] text-steel">
                <Lock aria-hidden className="mt-px size-3.5 shrink-0" />
                <span>
                  Review opens when this exact text has passed the server&apos;s automated checks in this format.
                  {review.status !== "not_submitted" && review.versionHash ? (
                    <>
                      {" "}
                      The earlier decision was for version <span className="mono text-[0.6875rem] text-ink">{shortHash(review.versionHash)}</span> and does not apply to a different text.
                    </>
                  ) : null}
                </span>
              </p>
            ) : (
              <>
                {view === "stale" && review.versionHash ? (
                  <p role="status" className="rounded-lg border border-hazard/40 bg-hazard/[0.06] px-3 py-2 text-xs leading-[1.125rem] text-ink">
                    The earlier decision ({VIEW_META[review.status === "not_submitted" ? "not_submitted" : review.status].word.toLowerCase()}) was for version{" "}
                    <span className="mono text-[0.6875rem]">{shortHash(review.versionHash)}</span>. This text is version <span className="mono text-[0.6875rem]">{shortHash(currentHash ?? "")}</span>, so it needs its own review.
                  </p>
                ) : null}

                {view === "not_submitted" || view === "stale" || view === "rejected" || view === "changes_requested" ? (
                  <div className="space-y-3">
                    {view === "rejected" || view === "changes_requested" ? (
                      <p className="text-xs leading-[1.125rem] text-steel">
                        {view === "rejected" ? "The reviewer rejected this version." : "The reviewer asked for changes to this version."} Edit the text and check it again; a new version needs a new review.
                      </p>
                    ) : null}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label htmlFor="reviewer" className="text-xs font-medium text-ink">
                          Assign reviewer
                        </label>
                        <DemoBadge size="xs" />
                      </div>
                      <select
                        id="reviewer"
                        value={reviewerId ?? ""}
                        onChange={(e) => setPickedReviewer(e.target.value || null)}
                        className="h-8 w-full rounded-lg border border-hairline bg-well px-2 text-[0.8125rem] text-ink"
                      >
                        {reviewers.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}, {m.title}
                            {m.reviewLanguages.includes(languageCode) ? ` (reads ${languageName})` : ""}
                          </option>
                        ))}
                      </select>
                      {reviewer && !reviewer.reviewLanguages.includes(languageCode) ? (
                        <p className="text-xs leading-[1.125rem] text-hazard">No sample reviewer in this organization is listed as reading {languageName}.</p>
                      ) : null}
                    </div>
                    {noteBox("Note for the reviewer", "Optional")}
                    <Button onClick={submit} size="sm" className="w-full sm:w-auto">
                      {view === "not_submitted" ? "Submit for review" : "Submit this version for review"}
                    </Button>
                  </div>
                ) : null}

                {view === "pending" ? (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2.5 rounded-lg border border-hairline bg-well px-3 py-2">
                      {reviewer ? <Avatar initials={reviewer.initials} size="sm" /> : null}
                      <p className="min-w-0 flex-1 text-xs leading-[1.125rem] text-steel">
                        <span className="block text-[0.8125rem] font-medium text-ink">{reviewer?.name ?? "Unassigned"}</span>
                        {reviewer ? reviewer.title : "No reviewer assigned"} · reviewing version <span className="mono text-[0.6875rem] text-ink">{shortHash(review.versionHash ?? "")}</span>
                      </p>
                      <DemoBadge size="xs" />
                    </div>
                    <fieldset className="space-y-1.5">
                      <legend className="text-xs font-medium text-ink">Reviewer checklist (for the human reviewer; not sent anywhere)</legend>
                      {COPY.reviewerChecklist.map((item, i) => (
                        <label key={item} className="flex items-start gap-2 text-[0.8125rem] leading-5 text-ink">
                          <input
                            type="checkbox"
                            className="mt-1 size-3.5 accent-[var(--lm-signal)]"
                            checked={ticks[i] ?? false}
                            onChange={(e) => setTicks((t) => t.map((v, j) => (j === i ? e.target.checked : v)))}
                          />
                          {item}
                        </label>
                      ))}
                    </fieldset>
                    {noteBox("Reviewer note", "What you checked, or what must change")}
                    <div className="flex flex-wrap gap-2" role="group" aria-label="Reviewer decision">
                      <Button onClick={() => decide("approved")} size="sm">
                        <Check aria-hidden /> Approve this version
                      </Button>
                      <Button onClick={() => decide("changes_requested")} size="sm" variant="outline">
                        Request changes
                      </Button>
                      <Button onClick={() => decide("rejected")} size="sm" variant="destructive">
                        Reject
                      </Button>
                    </div>
                    <p className="text-xs leading-[1.125rem] text-steel">
                      There are no accounts in this build, so you act for the reviewer here. The decision is recorded for version{" "}
                      <span className="mono text-[0.6875rem]">{shortHash(review.versionHash ?? "")}</span> only, in this browser.
                    </p>
                  </div>
                ) : null}

                {view === "approved" ? (
                  <p className="text-xs leading-[1.125rem] text-steel" data-testid="approval-line">
                    Approved by <span className="text-ink">{reviewer?.name ?? "the reviewer"}</span> for version <span className="mono text-[0.6875rem] text-ink">{shortHash(review.versionHash ?? "")}</span>. Any edit to the text
                    cancels this approval.
                  </p>
                ) : null}
              </>
            )}
          </Step>

          <Step n={3} title="Export" status={expView?.kind === "ready" ? "pass" : expView?.kind === "blocked" ? "blocked" : approved ? "info" : "not_checked"} word={expView?.kind === "blocked" ? "Blocked by the server" : exportWord}>
            {!approved ? (
              <p className="flex items-start gap-2 text-xs leading-[1.125rem] text-steel">
                <Lock aria-hidden className="mt-px size-3.5 shrink-0" />
                <span>Export opens only for text that passed the server&apos;s automated checks in this format, has not been edited since, and was approved by a person in that exact version.</span>
              </p>
            ) : (
              <>
                {demo ? (
                  <label className="flex items-start gap-2 rounded-lg border border-dashed border-steel/60 px-3 py-2 text-[0.8125rem] leading-5 text-ink">
                    <input type="checkbox" className="mt-1 size-3.5 accent-[var(--lm-signal)]" checked={simulateCancel} onChange={(e) => setSimulateCancel(e.target.checked)} />
                    <span>
                      Simulate NWS cancellation
                      <span className="block text-xs text-steel">{COPY.simulatedLabel}</span>
                    </span>
                  </label>
                ) : null}
                <div aria-live="polite" data-testid="alert-currency">
                  {banner ? (
                    <p className={cn("rounded-lg border px-3 py-2 text-xs leading-[1.125rem]", CURRENCY_TONE[banner.tone])}>
                      <span className="font-semibold">{banner.title}.</span> <span className="text-steel">{banner.reason}</span>
                    </p>
                  ) : status.isError ? (
                    <p className="rounded-lg border border-hazard/40 px-3 py-2 text-xs text-hazard">Alert status could not be checked here. Export will check it again on the server.</p>
                  ) : (
                    <p className="text-xs text-steel">Checking whether the alert is still current…</p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button onClick={prepare} disabled={exp.isPending} size="sm">
                    {exp.isPending ? <Loader2 aria-hidden className="animate-spin" /> : null}
                    Prepare export
                  </Button>
                  <Link
                    href={routes.studio({ incident: alertId, lang: languageCode })}
                    className="inline-flex h-7 items-center gap-1.5 rounded-md border border-hairline px-2.5 text-[0.8rem] font-medium text-ink hover:bg-well"
                  >
                    <PenTool aria-hidden className="size-3.5" /> Open in Design Studio
                  </Link>
                </div>
                <p className="text-xs leading-[1.125rem] text-steel">{COPY.neverSends}</p>
                {exp.isError ? <ErrorState error={exp.error} title="Export could not be prepared" /> : null}
                <div aria-live="polite" className="space-y-2">
                  {expView?.kind === "blocked" ? (
                    <p role="alert" className="rounded-lg border border-crimson/45 bg-glow px-3 py-2 text-[0.8125rem] leading-5 text-ink">
                      <span className="font-semibold text-crimson">Export blocked:</span> {expView.reason}
                    </p>
                  ) : null}
                  {expView?.kind === "ready" && exp.data ? (
                    <>
                      <pre data-testid="export-body" className="max-h-80 overflow-auto rounded-lg border border-hairline bg-canvas p-3 font-mono text-[0.6875rem] leading-[1.6] whitespace-pre-wrap text-ink">
                        {expView.body}
                      </pre>
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" variant="outline" onClick={() => void navigator.clipboard.writeText(expView.body).then(() => setCopied(true))}>
                          {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
                          {copied ? "Copied" : "Copy"}
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => download(exportFilename(alertId, languageCode, format, "txt"), expView.body, "text/plain;charset=utf-8")}>
                          <Download aria-hidden /> Download .txt
                        </Button>
                        {exp.data.record ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => download(exportFilename(alertId, languageCode, format, "json"), JSON.stringify(exp.data?.record, null, 2), "application/json")}
                          >
                            <Download aria-hidden /> Download verification record (.json)
                          </Button>
                        ) : null}
                      </div>
                    </>
                  ) : null}
                </div>
              </>
            )}
          </Step>
        </ol>

        {/* Notes and history: every action is traceable to a version */}
        <div className="mt-4 border-t border-hairline pt-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-medium text-ink">Review history</h3>
            <span className="inline-flex items-center gap-1.5 text-[0.6875rem] text-steel">
              <DemoBadge size="xs" /> sample people, kept in this browser
            </span>
          </div>
          {timeline.length > 0 ? (
            <Timeline label="Review history" entries={timeline} className="mt-3" />
          ) : (
            <p className="mt-1.5 flex items-center gap-2 text-xs text-steel">
              <StatusIcon status="draft" className="size-3.5" /> Nothing yet. Submitting, notes and decisions appear here with the version they were made for.
            </p>
          )}
          {exportable && view !== "pending" && view !== "not_submitted" && view !== "stale" && view !== "rejected" && view !== "changes_requested" ? (
            <div className="mt-3 space-y-2">
              {noteBox("Add a note", "Optional")}
              <Button size="sm" variant="outline" onClick={addNote} disabled={!note.trim()}>
                Add note
              </Button>
            </div>
          ) : null}
        </div>
      </PanelBody>
    </Panel>
  );
}
