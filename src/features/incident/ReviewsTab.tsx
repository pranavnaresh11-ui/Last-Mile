"use client";

import { useState } from "react";
import { Ban, CheckCircle2, MessageSquareWarning, UserCheck } from "lucide-react";
import type { Format } from "@/contracts";
import { DemoBadge } from "@/components/common/DemoBadge";
import { EmptyState } from "@/components/common/EmptyState";
import { Panel, PanelBody, PanelHeader } from "@/components/common/Panel";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { demoMember } from "@/demo";
import { useIncidentWorkspace } from "@/stores/incidentWorkspace";
import { FORMAT_LABEL, formatET, reviewStatusKind } from "./logic";
import { Callout, GateBadge, Hash, Person, SessionScopeNote, Translated } from "./parts";
import { approveBlockedReason, type ReviewDecision } from "./review";
import type { IncidentData } from "./useIncidentData";

export function ReviewsTab({ data, selected }: { data: IncidentData; selected: { languageCode: string; format: Format } | null }) {
  const [picked, setPicked] = useState<{ languageCode: string; format: Format } | null>(selected);
  const [note, setNote] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);

  const assignReviewer = useIncidentWorkspace((s) => s.assignReviewer);
  const requestReview = useIncidentWorkspace((s) => s.requestReview);
  const decide = useIncidentWorkspace((s) => s.decide);

  const targets = data.snapshots.map((s) => ({ languageCode: s.languageCode, format: s.format }));
  const current = picked ?? selected ?? targets[0] ?? null;
  const snap = current ? data.snapshot(current.languageCode, current.format) : undefined;
  const ver = current ? data.version(current.languageCode, current.format) : undefined;
  const rev = current ? data.review(current.languageCode, current.format) : undefined;

  if (!current || !snap || !ver || !rev) {
    return (
      <EmptyState title="No drafts available to review yet">
        Check a draft in Translation & Verification first. Every review decision is bound to an exact server-verified text hash.
      </EmptyState>
    );
  }

  const badge = reviewStatusKind(rev, ver);
  const reviewer = demoMember(rev.reviewerId);
  const approveBlocked = approveBlockedReason(rev, ver);

  const submitDecision = (decision: ReviewDecision) => {
    const out = decide(data.id, current.languageCode, current.format, ver, decision, note);
    if (!out.ok) {
      setFeedback(out.reason);
      return;
    }
    setFeedback(null);
    setNote("");
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-medium text-ink">Human review workflow</h2>
          <DemoBadge size="xs" />
        </div>
        <SessionScopeNote />
      </div>

      <div className="grid gap-5 lg:grid-cols-[19rem_minmax(0,1fr)]">
        <Panel aria-labelledby="rev-list-h">
          <PanelHeader id="rev-list-h" title="Drafts" description={`${targets.length} in session`} />
          <PanelBody flush>
            <ul className="divide-y divide-hairline">
              {targets.map((t) => {
                const active = t.languageCode === current.languageCode && t.format === current.format;
                const st = reviewStatusKind(data.review(t.languageCode, t.format), data.version(t.languageCode, t.format));
                return (
                  <li key={`${t.languageCode}-${t.format}`}>
                    <button
                      type="button"
                      onClick={() => {
                        setPicked(t);
                        setFeedback(null);
                      }}
                      className={`flex w-full items-start justify-between gap-2 px-4 py-3 text-left transition-colors hover:bg-well/60 ${active ? "bg-well" : ""}`}
                    >
                      <span className="min-w-0">
                        <span className="block text-[0.8125rem] font-medium text-ink">{data.languageName(t.languageCode)}</span>
                        <span className="block text-xs text-steel">{FORMAT_LABEL[t.format]}</span>
                      </span>
                      <StatusBadge status={st.status} variant="inline">
                        {st.label}
                      </StatusBadge>
                    </button>
                  </li>
                );
              })}
            </ul>
          </PanelBody>
        </Panel>

        <Panel aria-labelledby="rev-detail-h">
          <PanelHeader
            id="rev-detail-h"
            title={`${data.languageName(current.languageCode)} · ${FORMAT_LABEL[current.format]}`}
            badges={
              <>
                <GateBadge status={snap.gate.status} />
                <StatusBadge status={badge.status}>{badge.label}</StatusBadge>
              </>
            }
          />
          <PanelBody className="space-y-4">
            <div className="rounded-lg border border-hairline bg-well p-3.5 text-sm leading-6 text-ink">
              <Translated lang={current.languageCode}>{snap.gate.candidateText}</Translated>
              <p className="mt-2 text-xs text-steel">
                Exact version hash: <Hash value={snap.gate.textHash} />
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-xs text-steel">
                <span className="block font-medium text-ink">Assigned reviewer (sample team)</span>
                <select
                  value={rev.reviewerId ?? ""}
                  onChange={(e) => assignReviewer(data.id, current.languageCode, current.format, e.target.value || null)}
                  className="h-9 w-full rounded-lg border border-hairline bg-well px-2.5 text-[0.8125rem] text-ink"
                >
                  <option value="">Unassigned</option>
                  {data.assignable.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.title})
                    </option>
                  ))}
                </select>
              </label>

              <div className="flex items-end">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!rev.reviewerId}
                  onClick={() => requestReview(data.id, current.languageCode, current.format, ver, note)}
                >
                  <UserCheck aria-hidden /> Submit for review
                </Button>
              </div>
            </div>

            {reviewer ? (
              <div className="flex items-center gap-2 text-xs text-steel">
                <span>Current reviewer:</span>
                <Person member={reviewer} detail="title" />
              </div>
            ) : null}

            {approveBlocked ? (
              <Callout tone="hazard" icon={<Ban />} title="Approval locked for this version">
                <p>{approveBlocked}</p>
              </Callout>
            ) : null}

            <label className="block space-y-1 text-xs">
              <span className="font-medium text-ink">Reviewer notes (required for rejection or revision request)</span>
              <Textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={3}
                placeholder="Note exact phrasing checked or changes needed..."
                className="bg-well"
              />
            </label>

            {feedback ? <p className="text-xs text-crimson">{feedback}</p> : null}

            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" size="sm" disabled={Boolean(approveBlocked)} onClick={() => submitDecision("approved")}>
                <CheckCircle2 aria-hidden /> Approve exact version
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => submitDecision("changes_requested")}>
                <MessageSquareWarning aria-hidden /> Request changes
              </Button>
              <Button type="button" variant="destructive" size="sm" onClick={() => submitDecision("rejected")}>
                <Ban aria-hidden /> Reject
              </Button>
            </div>

            {rev.history.length > 0 ? (
              <div className="border-t border-hairline pt-3">
                <p className="eyebrow mb-2">Review history</p>
                <ul className="space-y-1.5 text-xs text-steel">
                  {rev.history.map((h, i) => (
                    <li key={`${h.at}-${i}`} className="flex flex-wrap items-baseline justify-between gap-2">
                      <span>
                        <span className="font-medium text-ink">{h.action.replace(/_/g, " ")}</span>
                        {h.note ? ` — ${h.note}` : ""}
                      </span>
                      <span className="mono text-[0.6875rem]">{formatET(h.at) ?? h.at}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </PanelBody>
        </Panel>
      </div>
    </div>
  );
}
