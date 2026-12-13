"use client";

import Link from "next/link";
import { ArrowUpRight, ClipboardCheck, Plus, RotateCcw, X } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Avatar } from "@/components/common/Avatar";
import { DemoBadge } from "@/components/common/DemoBadge";
import { EmptyState } from "@/components/common/EmptyState";
import { Panel, PanelBody, PanelFooter, PanelHeader } from "@/components/common/Panel";
import { StatusBadge, type StatusKind } from "@/components/common/StatusBadge";
import { Field, fieldAria } from "@/components/form/Field";
import { NativeSelect } from "@/components/form/NativeSelect";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import type { Format, GateStatus, LanguageInfo } from "@/contracts";
import { DEMO_CURRENT_USER_ID, type DemoReviewState } from "@/demo";
import { useLanguages } from "@/hooks/api";
import { DEMO_INCIDENT_ID, routes } from "@/lib/routes";
import { orderByPreference, usePreferencesStore } from "@/stores/preferences";
import { cn } from "cn";
import {
  FORMAT_LABEL,
  GATE_WORD,
  REQUEST_NOTE_MAX,
  REVIEWABLE_FORMATS,
  approvalBlocked,
  assignmentId,
  eligibleReviewers,
  findMember,
  formatEt,
  reviewView,
  shortHash,
  type GateSummary,
  type LocalAssignment,
  type ReviewDecision,
} from "./logic";
import { useOrgStore } from "./store";
import { draftKey, useDraftGates, useOrg, type DraftGate } from "./useOrg";

const GATE_STATUS: Record<GateStatus, StatusKind> = { passed_automated: "pass", failed: "fail", needs_human: "warn" };
const DECISION_LABEL: Record<Exclude<DemoReviewState, "pending">, string> = { approved: "Approved", changes_requested: "Changes requested", rejected: "Rejected" };

const languageLabel = (code: string, languages: LanguageInfo[] | undefined) => languages?.find((l) => l.code === code)?.name ?? code;

export function ReviewsTab() {
  const { org, roster, rosterData, assignments } = useOrg();
  const decisions = useOrgStore((s) => s.decisions);
  const setReviewer = useOrgStore((s) => s.setReviewer);
  const removeAssignment = useOrgStore((s) => s.removeAssignment);
  const clearDecision = useOrgStore((s) => s.clearDecision);
  const languages = useLanguages().data?.languages;
  const gates = useDraftGates(assignments);
  const [requesting, setRequesting] = useState(false);
  const [deciding, setDeciding] = useState<string | null>(null);
  const decidingAssignment = assignments.find((a) => a.id === deciding) ?? null;
  const decidingGate = decidingAssignment ? gates[draftKey(decidingAssignment)] : undefined;

  return (
    <>
      <Panel aria-labelledby="org-reviews">
        <PanelHeader
          id="org-reviews"
          title="Review assignments"
          badges={<DemoBadge size="xs" />}
          description="Who was asked to read which draft is sample data. The automated-check result in each row is read from the server."
          actions={
            <Button size="sm" onClick={() => setRequesting(true)}>
              <Plus aria-hidden /> Request review
            </Button>
          }
        />
        <PanelBody flush>
          {assignments.length === 0 ? (
            <EmptyState
              compact
              icon={ClipboardCheck}
              title="No review requests for this organization"
              action={
                <Button size="sm" variant="outline" onClick={() => setRequesting(true)}>
                  <Plus aria-hidden /> Request review
                </Button>
              }
            >
              Ask a reviewer on this team to read a draft from the Hurricane Ida replay.
            </EmptyState>
          ) : (
            <ul aria-label="Review assignments" className="divide-y divide-hairline">
              {assignments.map((a) => {
                const state = gates[draftKey(a)] ?? { state: "loading" as const };
                const gate = state.state === "ready" ? state.gate : null;
                const view = reviewView(decisions[a.id], gate);
                const reviewer = findMember(a.reviewerId, rosterData);
                const requester = findMember(a.requestedById, rosterData);
                const lang = languages?.find((l) => l.code === a.languageCode);
                const name = `${lang?.name ?? a.languageCode} ${FORMAT_LABEL[a.format as Format] ?? a.format}`;
                const candidates = eligibleReviewers(roster, a.languageCode).filter((m) => m.id !== a.requestedById);
                return (
                  <li key={a.id} data-assignment={a.id} className="grid gap-x-6 gap-y-3 px-4 py-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1.35fr)_13rem]">
                    <div className="min-w-0 space-y-1.5">
                      <h3 className="flex flex-wrap items-baseline gap-x-2 text-sm font-medium text-ink">
                        <span>
                          {lang?.name ?? a.languageCode}
                          {lang ? (
                            <span lang={lang.code} className="ml-1.5 font-normal text-steel">
                              {lang.nativeName}
                            </span>
                          ) : null}
                        </span>
                        <span className="text-[0.8125rem] font-normal text-steel">{FORMAT_LABEL[a.format as Format] ?? a.format}</span>
                      </h3>
                      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-steel">
                        <Link href={routes.incident(a.incidentId, { mode: "demo" })} className="text-ink underline decoration-hairline underline-offset-4 hover:decoration-steel">
                          Hurricane Ida replay
                        </Link>
                        <span>Requested by {requester?.name ?? "someone no longer on the team"}</span>
                        {a.local ? <span className="rounded border border-hairline bg-well px-1 text-[0.6875rem] leading-4">Added here</span> : null}
                      </p>
                      {a.note ? <p className="text-xs leading-[1.125rem] text-steel">“{a.note}”</p> : null}
                    </div>

                    <GateCell state={state} />

                    <div className="min-w-0 space-y-2">
                      <div>
                        <p className="eyebrow mb-1">Reviewer</p>
                        <div className="flex items-center gap-2">
                          <Avatar initials={reviewer?.initials ?? "?"} size="sm" />
                          <NativeSelect
                            aria-label={`Reviewer for ${name}`}
                            value={a.reviewerId}
                            wrapperClassName="flex-1"
                            onChange={(e) => {
                              const next = roster.find((m) => m.id === e.target.value);
                              if (!next) return;
                              setReviewer(org.id, a.id, next.id, `${name}: reviewer changed from ${reviewer?.name ?? "nobody"} to ${next.name}. Any earlier decision was cleared.`);
                              toast.success(`${next.name} now reviews ${name}`, { description: "Saved in this browser only. Nobody is notified." });
                            }}
                          >
                            {!candidates.some((m) => m.id === a.reviewerId) ? <option value={a.reviewerId}>{reviewer?.name ?? "Unassigned"} (no longer eligible)</option> : null}
                            {candidates.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.name}
                              </option>
                            ))}
                          </NativeSelect>
                        </div>
                      </div>
                      <div>
                        <p className="eyebrow mb-1">Human review</p>
                        <StatusBadge status={view.state}>{view.state === "pending" ? "Pending review" : DECISION_LABEL[view.state]}</StatusBadge>
                        {view.decision ? (
                          <p className="mt-1 text-xs leading-[1.125rem] text-steel">
                            For text version <span className="mono text-ink">{shortHash(view.decision.textHash)}</span>, {formatEt(view.decision.decidedAt)}
                            {view.decision.note ? <>. “{view.decision.note}”</> : null}
                          </p>
                        ) : null}
                        {view.lapsed ? <p className="mt-1 text-xs leading-[1.125rem] text-hazard">{view.lapsed}</p> : null}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 lg:col-span-3">
                      <Button size="sm" variant="outline" disabled={!gate} onClick={() => setDeciding(a.id)}>
                        <ClipboardCheck aria-hidden /> Record decision
                      </Button>
                      <Link href={routes.translate(a.incidentId, { lang: a.languageCode, format: a.format, mode: "demo" })} className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "text-steel hover:text-ink")}>
                        Open draft <ArrowUpRight aria-hidden />
                      </Link>
                      {view.decision ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-steel hover:text-ink"
                          onClick={() => {
                            clearDecision(org.id, a.id, `${name}: decision cleared. The review is pending again.`);
                            toast.success("Decision cleared", { description: "The review is pending again." });
                          }}
                        >
                          <RotateCcw aria-hidden /> Clear decision
                        </Button>
                      ) : null}
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-steel hover:text-crimson sm:ml-auto"
                        onClick={() => {
                          removeAssignment(org.id, a.id, `${name}: review request withdrawn.`);
                          toast.success("Review request withdrawn", { description: "Saved in this browser only." });
                        }}
                      >
                        <X aria-hidden /> Withdraw request
                      </Button>
                      {!gate && state.state !== "loading" ? <p className="w-full text-xs text-steel">A decision can be recorded only once the server returns the draft and its check result.</p> : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </PanelBody>
        <PanelFooter>
          <span>Decisions are recorded in this browser for the sample reviewer. An approval is offered only for a draft the server reports as passed, and only for that exact text.</span>
        </PanelFooter>
      </Panel>

      <RequestReviewDialog open={requesting} onOpenChange={setRequesting} languages={languages ?? []} />
      {decidingAssignment && decidingGate?.state === "ready" ? (
        <DecisionDialog
          key={decidingAssignment.id}
          assignment={decidingAssignment}
          gate={decidingGate.gate}
          languageName={languageLabel(decidingAssignment.languageCode, languages)}
          onClose={() => setDeciding(null)}
        />
      ) : null}
    </>
  );
}

/** The real automated-check result for the assigned draft. */
function GateCell({ state }: { state: DraftGate }) {
  return (
    <div className="min-w-0">
      <p className="eyebrow mb-1">Automated checks</p>
      {state.state === "loading" ? (
        <div aria-busy="true" className="space-y-1.5">
          <Skeleton className="h-5 w-44" />
          <Skeleton className="h-3.5 w-56" />
          <span className="sr-only">Loading the check result</span>
        </div>
      ) : state.state === "error" ? (
        <>
          <StatusBadge status="could_not_run">No check result</StatusBadge>
          <p className="mt-1 text-xs leading-[1.125rem] text-steel">{state.message}</p>
        </>
      ) : (
        <>
          <StatusBadge status={GATE_STATUS[state.gate.status]}>{GATE_WORD[state.gate.status]}</StatusBadge>
          {state.gate.failed.length > 0 ? (
            <ul className="mt-1.5 space-y-1 text-xs leading-[1.125rem] text-steel">
              {state.gate.failed.slice(0, 3).map((f) => (
                <li key={f.label}>
                  <span className="font-medium text-ink">{f.label}:</span> {f.reason}
                </li>
              ))}
              {state.gate.failed.length > 3 ? <li>and {state.gate.failed.length - 3} more failed checks</li> : null}
            </ul>
          ) : null}
          {state.gate.couldNotRun > 0 ? (
            <p className="mt-1 text-xs text-hazard">
              {state.gate.couldNotRun} {state.gate.couldNotRun === 1 ? "check" : "checks"} could not run.
            </p>
          ) : null}
          <p className="mt-1.5 text-[0.6875rem] leading-4 text-steel">
            Text version <span className="mono text-ink">{shortHash(state.gate.textHash)}</span> · checked <span className="mono">{formatEt(state.gate.checkedAt)}</span>
          </p>
        </>
      )}
    </div>
  );
}

/* ---------- Record a decision ---------- */

function DecisionDialog({ assignment, gate, languageName, onClose }: { assignment: LocalAssignment; gate: GateSummary; languageName: string; onClose: () => void }) {
  const { org, rosterData } = useOrg();
  const decide = useOrgStore((s) => s.decide);
  const reviewer = findMember(assignment.reviewerId, rosterData);
  const blocked = approvalBlocked(gate);
  const [choice, setChoice] = useState<ReviewDecision["state"]>(blocked ? "changes_requested" : "approved");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const name = `${languageName} ${FORMAT_LABEL[assignment.format as Format] ?? assignment.format}`;
  const options: { value: ReviewDecision["state"]; label: string; hint: string; disabled?: boolean }[] = [
    { value: "approved", label: "Approve this exact text", hint: blocked ?? "The text passed the automated checks. Approval is recorded for this version only.", disabled: Boolean(blocked) },
    { value: "changes_requested", label: "Ask for changes", hint: "The draft goes back to be edited and checked again." },
    { value: "rejected", label: "Reject", hint: "The draft should not be used." },
  ];

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = note.trim();
    if (choice === "approved" && blocked) return setError(blocked);
    if (choice !== "approved" && trimmed.length < 5) return setError("Say what is wrong, so the person fixing the draft knows what to change.");
    if (trimmed.length > REQUEST_NOTE_MAX) return setError(`Keep the note under ${REQUEST_NOTE_MAX} characters.`);
    decide(
      org.id,
      assignment.id,
      { state: choice, textHash: gate.textHash, note: trimmed, decidedAt: new Date().toISOString(), reviewerId: assignment.reviewerId },
      `${name}: ${DECISION_LABEL[choice].toLowerCase()} by ${reviewer?.name ?? "the reviewer"} for text version ${shortHash(gate.textHash)}.`,
    );
    toast.success(`${DECISION_LABEL[choice]}: ${name}`, { description: `Recorded for text version ${shortHash(gate.textHash)}, in this browser only.` });
    onClose();
  };

  return (
    <Dialog open onOpenChange={(o) => (o ? null : onClose())}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
        <form onSubmit={submit} noValidate className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Review: {name}</DialogTitle>
            <DialogDescription>
              Recording as {reviewer?.name ?? "the reviewer"} (sample user). This demonstrates the review step; it is not a signed approval.
            </DialogDescription>
          </DialogHeader>

          <div className="rounded-lg border border-hairline bg-well">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline px-3 py-2">
              <span className="text-[0.6875rem] font-semibold tracking-[0.06em] text-hazard uppercase">Unofficial draft</span>
              <StatusBadge status={GATE_STATUS[gate.status]}>{GATE_WORD[gate.status]}</StatusBadge>
            </div>
            <p lang={assignment.languageCode} className="px-3 py-2.5 text-sm leading-6 break-words whitespace-pre-wrap text-ink">
              {gate.candidateText}
            </p>
            <p className="border-t border-hairline px-3 py-1.5 text-[0.6875rem] text-steel">
              Text version <span className="mono text-ink">{shortHash(gate.textHash)}</span> · checked <span className="mono">{formatEt(gate.checkedAt)}</span>
            </p>
          </div>

          <fieldset className="space-y-1.5">
            <legend className="mb-1 text-xs font-medium text-ink">Decision</legend>
            {options.map((o) => (
              <label key={o.value} className={cn("flex gap-2.5 rounded-lg border px-3 py-2", choice === o.value ? "border-steel/60 bg-well" : "border-hairline", o.disabled ? "opacity-60" : "cursor-pointer")}>
                <input
                  type="radio"
                  name="decision"
                  value={o.value}
                  checked={choice === o.value}
                  disabled={o.disabled}
                  onChange={() => {
                    setChoice(o.value);
                    setError(null);
                  }}
                  className="mt-0.5 size-3.5 accent-[var(--lm-signal)]"
                />
                <span className="min-w-0">
                  <span className="block text-[0.8125rem] font-medium text-ink">{o.label}</span>
                  <span className="block text-xs leading-[1.125rem] text-steel">{o.hint}</span>
                </span>
              </label>
            ))}
          </fieldset>

          <Field id="decision-note" label={choice === "approved" ? "Note (optional)" : "What needs to change"} required={choice !== "approved"} error={error}>
            <Textarea
              id="decision-note"
              value={note}
              maxLength={REQUEST_NOTE_MAX + 40}
              onChange={(e) => {
                setNote(e.target.value);
                setError(null);
              }}
              className="min-h-20 bg-well"
              {...fieldAria("decision-note", error)}
            />
          </Field>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit">Record decision</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ---------- Request a review ---------- */

function RequestReviewDialog({ open, onOpenChange, languages }: { open: boolean; onOpenChange: (open: boolean) => void; languages: LanguageInfo[] }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">{open ? <RequestReviewForm languages={languages} onDone={() => onOpenChange(false)} /> : null}</DialogContent>
    </Dialog>
  );
}

function RequestReviewForm({ languages, onDone }: { languages: LanguageInfo[]; onDone: () => void }) {
  const { org, roster, assignments, preferences } = useOrg();
  const addAssignment = useOrgStore((s) => s.addAssignment);
  const preferred = usePreferencesStore((s) => s.preferredLanguages);
  const defaultFormat = usePreferencesStore((s) => s.defaultFormat);
  const ordered = useMemo(() => orderByPreference(languages, preferred), [languages, preferred]);
  const firstCovered = ordered.find((l) => eligibleReviewers(roster, l.code).some((m) => m.id !== DEMO_CURRENT_USER_ID)) ?? ordered[0];
  const [languageCode, setLanguageCode] = useState(firstCovered?.code ?? "");
  const [format, setFormat] = useState<Format>(REVIEWABLE_FORMATS.includes(defaultFormat) ? defaultFormat : "wea360");
  const candidates = eligibleReviewers(roster, languageCode).filter((m) => m.id !== DEMO_CURRENT_USER_ID);
  const [reviewerChoice, setReviewerChoice] = useState("");
  const reviewerId = candidates.some((m) => m.id === reviewerChoice) ? reviewerChoice : (candidates[0]?.id ?? "");
  const [note, setNote] = useState(preferences.requestNote);
  const [error, setError] = useState<string | null>(null);
  const language = languages.find((l) => l.code === languageCode);
  const duplicate = assignments.some((a) => a.languageCode === languageCode && a.format === format);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!language) return setError("Choose a language.");
    if (!reviewerId) return setError(`Nobody on this team reviews ${language.name}. Add a reviewer under Members first.`);
    if (duplicate) return setError(`A review of the ${language.name} ${FORMAT_LABEL[format]} draft is already requested.`);
    if (note.trim().length > REQUEST_NOTE_MAX) return setError(`Keep the note under ${REQUEST_NOTE_MAX} characters.`);
    const reviewer = roster.find((m) => m.id === reviewerId);
    addAssignment(
      { id: assignmentId(org.id, languageCode, format), incidentId: DEMO_INCIDENT_ID, languageCode, format, reviewerId, requestedById: DEMO_CURRENT_USER_ID, state: "pending", note: note.trim() || undefined, orgId: org.id, local: true },
      `${language.name} ${FORMAT_LABEL[format]}: review requested from ${reviewer?.name ?? "a reviewer"}.`,
    );
    toast.success(`Review requested from ${reviewer?.name}`, { description: "Saved in this browser only. Nobody is notified." });
    onDone();
  };

  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          Request a review <DemoBadge size="xs" />
        </DialogTitle>
        <DialogDescription>For a draft in the Hurricane Ida replay. The request is kept in this browser; nobody is notified.</DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="request-language" label="Language">
          <NativeSelect
            id="request-language"
            wrapperClassName="w-full"
            value={languageCode}
            onChange={(e) => {
              setLanguageCode(e.target.value);
              setError(null);
            }}
          >
            {ordered.length === 0 ? <option value="">Loading languages</option> : null}
            {ordered.map((l) => (
              <option key={l.code} value={l.code}>
                {l.name} ({l.nativeName})
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field id="request-format" label="Format">
          <NativeSelect
            id="request-format"
            wrapperClassName="w-full"
            value={format}
            onChange={(e) => {
              setFormat(e.target.value as Format);
              setError(null);
            }}
          >
            {REVIEWABLE_FORMATS.map((f) => (
              <option key={f} value={f}>
                {FORMAT_LABEL[f]}
              </option>
            ))}
          </NativeSelect>
        </Field>
      </div>
      <Field id="request-reviewer" label="Reviewer" hint={candidates.length === 0 && language ? `Nobody on this team reviews ${language.name}.` : "People whose role reviews drafts and who read this language. You cannot review your own request."}>
        <NativeSelect id="request-reviewer" wrapperClassName="w-full" value={reviewerId} disabled={candidates.length === 0} onChange={(e) => setReviewerChoice(e.target.value)} aria-describedby="request-reviewer-hint">
          {candidates.length === 0 ? <option value="">No eligible reviewer</option> : null}
          {candidates.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}, {m.title}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field id="request-note" label="Note to the reviewer" hint={`${note.trim().length} of ${REQUEST_NOTE_MAX} characters`} error={error}>
        <Textarea
          id="request-note"
          value={note}
          onChange={(e) => {
            setNote(e.target.value);
            setError(null);
          }}
          className="min-h-20 bg-well"
          {...fieldAria("request-note", error, true)}
        />
      </Field>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit">Request review</Button>
      </DialogFooter>
    </form>
  );
}
