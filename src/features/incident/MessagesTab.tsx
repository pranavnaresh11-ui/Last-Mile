"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Ban, CircleCheck, ExternalLink, TriangleAlert } from "lucide-react";
import type { Format } from "@/contracts";
import { EmptyState } from "@/components/common/EmptyState";
import { ModelName } from "@/components/common/ModelName";
import { Panel, PanelBody, PanelHeader } from "@/components/common/Panel";
import { StatusBadge } from "@/components/common/StatusBadge";
import { buttonVariants } from "@/components/ui/button";
import { routes } from "@/lib/routes";
import { FORMAT_LABEL, FORMAT_ORDER, breakdown, formatET, reviewStatusKind, whyBlocked } from "./logic";
import { Callout, GateBadge, Hash, TabJump, Translated } from "./parts";
import type { IncidentData } from "./useIncidentData";

export function MessagesTab({ data, selected }: { data: IncidentData; selected: { languageCode: string; format: Format } | null }) {
  const [picked, setPicked] = useState<{ languageCode: string; format: Format } | null>(selected);
  const current = picked ?? selected ?? (data.snapshots[0] ? { languageCode: data.snapshots[0].languageCode, format: data.snapshots[0].format } : null);
  const snap = current ? data.snapshot(current.languageCode, current.format) : undefined;
  const rev = current ? data.review(current.languageCode, current.format) : undefined;
  const ver = current ? data.version(current.languageCode, current.format) : undefined;

  if (data.snapshots.length === 0) {
    return (
      <EmptyState
        title="No checked drafts in this session yet"
        action={
          <Link href={routes.translate(data.alert.id, { mode: data.mode, lang: data.supported[0]?.code, format: "wea360" })} className={buttonVariants({ size: "sm" })}>
            Open Translation & Verification <ArrowRight aria-hidden />
          </Link>
        }
      >
        Draft and verify a message in Translation & Verification; every checked version appears here automatically.
      </EmptyState>
    );
  }

  const ordered = [...data.snapshots].sort(
    (a, b) => a.languageCode.localeCompare(b.languageCode) || FORMAT_ORDER.indexOf(a.format) - FORMAT_ORDER.indexOf(b.format),
  );
  const blocked = snap ? whyBlocked(snap) : null;
  const counts = snap ? breakdown(snap.gate.checks) : null;
  const reviewBadge = rev && ver ? reviewStatusKind(rev, ver) : null;

  return (
    <div className="grid gap-5 lg:grid-cols-[20rem_minmax(0,1fr)]">
      <Panel aria-labelledby="msg-list-h">
        <PanelHeader id="msg-list-h" title="Checked drafts" description={`${ordered.length} in this session`} />
        <PanelBody flush>
          <ul className="divide-y divide-hairline">
            {ordered.map((s) => {
              const active = current?.languageCode === s.languageCode && current?.format === s.format;
              return (
                <li key={`${s.languageCode}-${s.format}`}>
                  <button
                    type="button"
                    onClick={() => setPicked({ languageCode: s.languageCode, format: s.format })}
                    className={`flex w-full items-start justify-between gap-2 px-4 py-3 text-left transition-colors hover:bg-well/60 ${active ? "bg-well" : ""}`}
                  >
                    <span className="min-w-0">
                      <span className="block text-[0.8125rem] font-medium text-ink">{data.languageName(s.languageCode)}</span>
                      <span className="block text-xs text-steel">{FORMAT_LABEL[s.format]}</span>
                    </span>
                    <GateBadge status={s.gate.status} short />
                  </button>
                </li>
              );
            })}
          </ul>
        </PanelBody>
      </Panel>

      <div className="min-w-0 space-y-4">
        {snap && current ? (
          <Panel aria-labelledby="msg-detail-h">
            <PanelHeader
              id="msg-detail-h"
              title={`${data.languageName(current.languageCode)} · ${FORMAT_LABEL[current.format]}`}
              badges={
                <>
                  <GateBadge status={snap.gate.status} />
                  {reviewBadge ? <StatusBadge status={reviewBadge.status}>{reviewBadge.label}</StatusBadge> : null}
                </>
              }
              actions={
                <Link
                  href={routes.translate(data.alert.id, { mode: data.mode, lang: current.languageCode, format: current.format })}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  Open in workspace <ExternalLink aria-hidden className="size-3.5" />
                </Link>
              }
            />
            <PanelBody className="space-y-4">
              {blocked ? (
                <Callout tone={snap.gate.status === "failed" ? "crimson" : "hazard"} icon={snap.gate.status === "failed" ? <Ban /> : <TriangleAlert />} title={blocked.headline}>
                  {blocked.reasons.length > 0 ? (
                    <ul className="list-disc space-y-1 pl-4">
                      {blocked.reasons.map((r, idx) => (
                        <li key={idx}>
                          <span className="font-medium text-ink">{r.label}:</span> {r.reason}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </Callout>
              ) : (
                <Callout tone="sage" icon={<CircleCheck />} title="Passed automated checks">
                  <p>All {counts?.passed.length ?? 0} checks that ran passed. A human reviewer must still approve this exact text version before export.</p>
                </Callout>
              )}

              <div>
                <p className="eyebrow mb-1.5">Candidate text</p>
                <div className="rounded-lg border border-hairline bg-well p-3.5 text-sm leading-6 text-ink">
                  <Translated lang={current.languageCode}>{snap.gate.candidateText}</Translated>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-hairline pt-3 text-xs text-steel">
                <span>
                  Version hash: <Hash value={snap.gate.textHash} />
                </span>
                <span>
                  Checked: <span className="mono text-ink">{formatET(snap.gate.checkedAt) ?? snap.gate.checkedAt}</span>
                </span>
                <span>
                  Generator: <ModelName id={snap.gate.modelIds.generator} />
                </span>
                <span>
                  Verifier: <ModelName id={snap.gate.modelIds.verifier} />
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-4 border-t border-hairline pt-3">
                <TabJump tab="reviews" message={current}>
                  Review this version
                </TabJump>
                <TabJump tab="exports" message={current}>
                  Check export readiness
                </TabJump>
              </div>
            </PanelBody>
          </Panel>
        ) : null}
      </div>
    </div>
  );
}
