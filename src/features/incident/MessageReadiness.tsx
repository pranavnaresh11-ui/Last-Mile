"use client";

import Link from "next/link";
import { Ban, CircleCheck, CircleDashed, PencilLine, TriangleAlert } from "lucide-react";
import type { Format } from "@/contracts";
import { estimateLabel } from "@/components/common/EstimateText";
import { EmptyState } from "@/components/common/EmptyState";
import { Panel, PanelBody, PanelHeader } from "@/components/common/Panel";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { FLAG_TEXT, languageFlag } from "@/features/alert/labels";
import { routes } from "@/lib/routes";
import { cn } from "cn";
import { FORMAT_LABEL, FORMAT_ORDER, FORMAT_SHORT, GATE_SHORT, languageStory } from "./logic";
import { Callout, TabJump, Translated, useIncidentNav } from "./parts";
import type { IncidentData } from "./useIncidentData";

const CHIP = {
  passed_automated: { Icon: CircleCheck, className: "border-sage/40 bg-sage/10 text-sage" },
  failed: { Icon: Ban, className: "border-crimson/45 bg-glow text-crimson" },
  needs_human: { Icon: TriangleAlert, className: "border-hazard/40 bg-hazard/10 text-hazard" },
} as const;

/** One format's state for a language: the server's word, or "No draft". Opens the message. */
export function FormatChip({ data, languageCode, format }: { data: IncidentData; languageCode: string; format: Format }) {
  const nav = useIncidentNav();
  const snap = data.snapshot(languageCode, format);
  const name = `${data.languageName(languageCode)}, ${FORMAT_LABEL[format]}`;
  if (!snap) {
    return (
      <button
        type="button"
        onClick={() => nav.go("messages", { languageCode, format })}
        aria-label={`${name}: no draft in this session`}
        className="inline-flex h-6 items-center gap-1 rounded-md border border-dashed border-hairline px-1.5 text-[0.6875rem] font-medium text-steel hover:border-steel/60 hover:text-ink"
      >
        <CircleDashed aria-hidden className="size-3" />
        <span className="mono">{FORMAT_SHORT[format]}</span>
        <span className="hidden sm:inline">No draft</span>
      </button>
    );
  }
  const { Icon, className } = CHIP[snap.gate.status];
  return (
    <button
      type="button"
      onClick={() => nav.go("messages", { languageCode, format })}
      aria-label={`${name}: ${GATE_SHORT[snap.gate.status]}`}
      className={cn("inline-flex h-6 items-center gap-1 rounded-md border px-1.5 text-[0.6875rem] font-medium hover:brightness-125", className)}
    >
      <Icon aria-hidden className="size-3" />
      <span className="mono">{FORMAT_SHORT[format]}</span>
      <span>{GATE_SHORT[snap.gate.status]}</span>
    </button>
  );
}

/**
 * The message story for each language Last Mile can draft: which formats passed the automated checks, which are
 * blocked and why. Built only from server results held in this session, so it changes when the results change.
 */
export function MessageReadiness({ data }: { data: IncidentData }) {
  const estimates = new Map((data.impact?.languages ?? []).map((l) => [l.code, l]));
  return (
    <Panel aria-labelledby="readiness-h">
      <PanelHeader
        id="readiness-h"
        title="Message readiness"
        description={data.mode === "demo" ? "Precomputed drafts for the replay, with the server's check results." : "Drafts checked in this session."}
        actions={<TabJump tab="messages">All messages</TabJump>}
      />
      <PanelBody flush>
        {data.languagesLoading ? (
          <div className="space-y-3 p-4" aria-busy="true">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        ) : data.supported.length === 0 ? (
          <EmptyState compact title="No language can be drafted yet">
            No language has sourced word lists, so nothing can be checked.
          </EmptyState>
        ) : (
          <ul className="divide-y divide-hairline">
            {data.supported.map((l) => {
              const story = languageStory(l.code, data.snapshots);
              const est = estimates.get(l.code);
              const firstBlocked = story.blocked[0];
              const loading = data.draftsLoading && story.tone === "none";
              return (
                <li key={l.code} className="space-y-3 px-4 py-3.5" data-language={l.code}>
                  <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-baseline gap-x-2">
                        <span className="text-sm font-medium text-ink">{l.name}</span>
                        <Translated lang={l.code} className="text-[0.8125rem] text-steel">
                          {l.nativeName}
                        </Translated>
                      </p>
                      <p className="mt-0.5 text-xs leading-[1.125rem] text-steel">
                        {est ? (
                          <>
                            <span className="tabular">{estimateLabel(est.estimate)}</span> people in this area · {FLAG_TEXT[languageFlag(est)]}
                          </>
                        ) : (
                          "No estimate for this language in this area"
                        )}
                      </p>
                    </div>
                    <Link href={routes.translate(data.id, { lang: l.code, format: "wea360", mode: data.mode })} className={cn(buttonVariants({ size: "sm", variant: story.tone === "none" ? "default" : "outline" }), "shrink-0")}>
                      <PencilLine aria-hidden /> Write alert<span className="sr-only"> in {l.name}</span>
                    </Link>
                  </div>

                  {loading ? (
                    <Skeleton className="h-6 w-72 max-w-full" />
                  ) : (
                    <>
                      <p
                        data-story-tone={story.tone}
                        className={cn(
                          "flex items-start gap-1.5 text-[0.8125rem] leading-5 font-medium",
                          story.tone === "pass" || story.tone === "mixed" ? "text-ink" : story.tone === "blocked" ? "text-ink" : "text-steel",
                        )}
                      >
                        {story.passing.length > 0 ? (
                          <CircleCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-sage" />
                        ) : story.tone === "blocked" ? (
                          <Ban aria-hidden className="mt-0.5 size-4 shrink-0 text-crimson" />
                        ) : (
                          <CircleDashed aria-hidden className="mt-0.5 size-4 shrink-0 text-steel" />
                        )}
                        <span>{story.headline}</span>
                      </p>
                      <div className="flex flex-wrap gap-1.5" role="group" aria-label={`${l.name} formats`}>
                        {FORMAT_ORDER.map((f) => (
                          <FormatChip key={f} data={data} languageCode={l.code} format={f} />
                        ))}
                      </div>
                      {firstBlocked ? (
                        <Callout tone="crimson" icon={<Ban aria-hidden />} title={`Why blocked: ${FORMAT_LABEL[firstBlocked.format]}`}>
                          <p>
                            {firstBlocked.label ? <span className="font-medium text-ink">{firstBlocked.label}. </span> : null}
                            {firstBlocked.reason ?? "The server did not give a failing check."}
                          </p>
                          <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                            <TabJump tab="messages" message={{ languageCode: l.code, format: firstBlocked.format }} className="text-ink underline decoration-hairline underline-offset-2">
                              See the failing checks
                            </TabJump>
                            {story.blocked.length > 1 ? <span className="text-xs">{story.blocked.length - 1} more blocked {story.blocked.length - 1 === 1 ? "format" : "formats"}</span> : null}
                          </p>
                        </Callout>
                      ) : null}
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </PanelBody>
    </Panel>
  );
}
