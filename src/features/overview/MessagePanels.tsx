"use client";

import Link from "next/link";
import { ArrowRight, ChevronRight } from "lucide-react";
import { DEMO_REVIEW_ASSIGNMENTS, demoMember, demoOrg } from "@/demo";
import { Avatar } from "@/components/common/Avatar";
import { DemoBadge } from "@/components/common/DemoBadge";
import { EmptyState } from "@/components/common/EmptyState";
import { Panel, PanelBody, PanelFooter, PanelHeader } from "@/components/common/Panel";
import { StatusBadge, type StatusKind } from "@/components/common/StatusBadge";
import { modelLabel } from "@/lib/client/modelLabel";
import { routes } from "@/lib/routes";
import { FORMAT_LABEL, byRecency, pipelineCounts, shortReason, type MessageSummary, type Verdict } from "./messages";
import { etDateTime } from "./time";

export const VERDICT_BADGE: Record<Verdict, { status: StatusKind; text: string }> = {
  ready: { status: "pass", text: "Passed automated checks" },
  unsigned: { status: "warn", text: "Passed, token not signed" },
  needs_human: { status: "pending", text: "Needs human review" },
  blocked: { status: "blocked", text: "Export blocked" },
};

/** One line that explains the row, in the server's own words. */
function detail(m: MessageSummary): string {
  if (m.verdict === "ready") return `All ${m.ran} checks that ran passed. The server signed an export token.`;
  if (m.verdict === "unsigned") return "The checks passed, but the server could not sign an export token, so it cannot be exported.";
  const first = m.failures[0];
  const more = m.failures.length > 1 ? ` ${m.failures.length - 1} more failed.` : "";
  const skipped = m.couldNotRun > 0 ? ` ${m.couldNotRun} could not run.` : "";
  if (first) return `${first.label}: ${shortReason(first.reason, 150)}${more}${skipped}`;
  return m.humanNote ?? `The draft did not pass.${skipped}`;
}

const uniq = (xs: (string | null)[]) => [...new Set(xs.filter((x): x is string => Boolean(x)))];

/**
 * Recent verification results: the replay drafts as the server checked them. Rows, verdicts, failed
 * checks and times all come from the real results; a pass is shown only with a signed token.
 */
export function VerificationPanel({ messages, problem, incidentId, limit = 6 }: { messages: MessageSummary[]; problem: string | null; incidentId: string; limit?: number }) {
  const rows = byRecency(messages);
  const shown = rows.slice(0, limit);
  const counts = pipelineCounts(messages);
  const checkers = uniq(messages.map((m) => modelLabel(m.verifier)));
  const writers = uniq(messages.map((m) => modelLabel(m.generator)));

  return (
    <Panel aria-labelledby="results-h">
      <PanelHeader
        id="results-h"
        title="Recent verification results"
        description="Replay drafts, checked on the server. A check that could not run is never counted as a pass."
        badges={<DemoBadge size="xs" />}
      />
      <PanelBody flush>
        {messages.length === 0 ? (
          <EmptyState compact title="No verification results to show">
            {problem ?? "The server holds no replay results."}
          </EmptyState>
        ) : (
          <>
            <dl aria-label="Replay drafts by result" className="grid grid-cols-3 divide-x divide-hairline border-b border-hairline text-xs">
              {(
                [
                  ["Ready for export", counts.ready, "pass"],
                  ["Need human review", counts.needsHuman, "pending"],
                  ["Blocked", counts.blocked, "blocked"],
                ] as const
              ).map(([label, value, status]) => (
                <div key={label} className="flex items-baseline justify-between gap-2 px-4 py-2">
                  <dt>
                    <StatusBadge status={status} variant="inline">
                      {label}
                    </StatusBadge>
                  </dt>
                  <dd className="tabular text-[0.8125rem] font-medium text-ink">{value}</dd>
                </div>
              ))}
            </dl>
            <ul className="divide-y divide-hairline">
              {shown.map((m) => {
                const badge = VERDICT_BADGE[m.verdict];
                return (
                  <li key={`${m.languageCode}-${m.format}`} data-testid={`result-${m.languageCode}-${m.format}`} data-verdict={m.verdict}>
                    <Link
                      href={routes.translate(incidentId, { lang: m.languageCode, format: m.format, mode: "demo" })}
                      className="group/row grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-1 px-4 py-2.5 transition-colors duration-fast hover:bg-well/50 focus-visible:outline-offset-[-2px]"
                    >
                      <span className="min-w-0">
                        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="text-[0.8125rem] leading-5 font-medium text-ink">
                            {m.languageName} <span className="font-normal text-steel">· {FORMAT_LABEL[m.format]}</span>
                          </span>
                          <StatusBadge status={badge.status}>{badge.text}</StatusBadge>
                        </span>
                        <span className="mt-0.5 line-clamp-2 block text-xs leading-[1.125rem] text-steel">{detail(m)}</span>
                      </span>
                      <span className="flex items-center gap-2 pt-0.5">
                        <time className="mono hidden text-[0.6875rem] whitespace-nowrap text-steel sm:block" dateTime={m.checkedAt}>
                          {etDateTime(m.checkedAt)}
                        </time>
                        <ChevronRight aria-hidden className="size-4 shrink-0 text-steel/80 group-hover/row:text-ink" />
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </PanelBody>
      {messages.length > 0 ? (
        <PanelFooter>
          <span>
            {checkers.length > 0 ? `Checked by ${checkers.join(", ")}` : "Checker model not recorded"}
            {writers.length > 0 ? `; written by ${writers.join(", ")}` : ""}. Precomputed for the replay; model output not edited.
          </span>
          <Link href={routes.translateIndex({ incident: incidentId })} className="inline-flex items-center gap-1 text-ink hover:underline">
            {rows.length > shown.length ? `All ${rows.length} drafts` : "Open Translation & Verification"} <ArrowRight aria-hidden className="size-3" />
          </Link>
        </PanelFooter>
      ) : null}
    </Panel>
  );
}

/**
 * Pending approvals. The people and requests are SAMPLE data (src/demo), labeled DEMO DATA. The line
 * "Automated checks" on each request is the real server verdict for that exact language and format.
 */
export function ApprovalsPanel({ messages, orgId, incidentId }: { messages: MessageSummary[]; orgId: string; incidentId: string }) {
  const org = demoOrg(orgId);
  const requests = DEMO_REVIEW_ASSIGNMENTS.filter((r) => r.incidentId === incidentId && r.state === "pending")
    .map((r) => ({ r, reviewer: demoMember(r.reviewerId), requester: demoMember(r.requestedById), draft: messages.find((m) => m.languageCode === r.languageCode && m.format === r.format) }))
    .filter(({ reviewer }) => reviewer?.orgId === org.id);

  return (
    <Panel aria-labelledby="approvals-h">
      <PanelHeader id="approvals-h" title="Pending approvals" description={`Review requests in ${org.shortName}`} badges={<DemoBadge size="xs" />} />
      <PanelBody flush>
        {requests.length === 0 ? (
          <EmptyState compact title="No review requests">
            This sample organization has no open review requests.
          </EmptyState>
        ) : (
          <ul className="divide-y divide-hairline">
            {requests.map(({ r, reviewer, requester, draft }) => {
              const badge = draft ? VERDICT_BADGE[draft.verdict] : null;
              return (
                <li key={r.id} data-testid={`approval-${r.languageCode}-${r.format}`}>
                  <Link
                    href={routes.translate(incidentId, { lang: r.languageCode, format: r.format, mode: "demo" })}
                    className="group/row flex items-start gap-3 px-4 py-3 transition-colors duration-fast hover:bg-well/50 focus-visible:outline-offset-[-2px]"
                  >
                    <Avatar initials={reviewer?.initials ?? "?"} size="md" />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="text-[0.8125rem] leading-5 font-medium text-ink">
                          {draft?.languageName ?? r.languageCode.toUpperCase()} <span className="font-normal text-steel">· {FORMAT_LABEL[draft?.format ?? "wea360"]}</span>
                        </span>
                        <StatusBadge status="pending" />
                      </span>
                      <span className="mt-0.5 block text-xs leading-[1.125rem] text-steel">
                        Reviewer {reviewer?.name ?? "not assigned"}
                        {requester ? `, asked by ${requester.name}` : ""}
                      </span>
                      <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-steel">
                        Automated checks:
                        {badge ? (
                          <StatusBadge status={badge.status} variant="inline">
                            {badge.text}
                          </StatusBadge>
                        ) : (
                          <StatusBadge status="not_checked" variant="inline" />
                        )}
                      </span>
                    </span>
                    <ChevronRight aria-hidden className="mt-0.5 size-4 shrink-0 text-steel/80 group-hover/row:text-ink" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </PanelBody>
      <PanelFooter>
        <span>Sample reviewers. An approval covers one exact version of the text and cannot unlock a draft the checks have blocked.</span>
      </PanelFooter>
    </Panel>
  );
}
