"use client";

import { useState } from "react";
import { ChevronRight, CircleAlert } from "lucide-react";
import { COPY, type CheckId, type GateResult } from "@/contracts";
import { ModelName } from "@/components/common/ModelName";
import { Panel, PanelBody, PanelHeader } from "@/components/common/Panel";
import { StatusBadge, StatusIcon } from "@/components/common/StatusBadge";
import { VerificationRow } from "@/components/message/VerificationRow";
import { shortHash } from "@/features/studio/logic";
import { couldNotRunSummary } from "@/features/verification/logic";
import { cn } from "cn";
import { FactCompare } from "./FactCompare";
import { GATE_STATUS_KIND, LAYER_TAG, WHY_COPY, detailLines, formatEt, humanizeText, orderedGroups, rowStatus, shownGroupOf, tally, whyBlocked, type GateGroupKey } from "./logic";

const WORD_TONE = {
  pass: "text-sage",
  fail: "text-crimson",
  warn: "text-hazard",
  could_not_run: "text-hazard",
  skipped: "text-steel",
  not_checked: "text-steel",
  pending: "text-hazard",
} as const;

/**
 * The verification gate for one checked text: verdict, a plain "why blocked" list, the server's rows grouped
 * by the fact a reader cares about, and the back-translation compared fact by fact.
 *
 * Shows only what the server returned. `edited` dims the result and says which version it belongs to.
 */
export function GatePanel({
  gate,
  edited = false,
  placeholder = false,
  languageName,
  headingId = "vc-h",
  title = "Verification gate",
  emptyText = "No checks have run on this text yet.",
  badges,
  showCompare = true,
  className,
}: {
  /** The last result the server returned for this message, or null. */
  gate: GateResult | null;
  /** The text on screen is no longer the text the server checked. */
  edited?: boolean;
  /** The server answered with fixture data: no result is shown. */
  placeholder?: boolean;
  languageName: string;
  headingId?: string;
  title?: string;
  emptyText?: string;
  badges?: React.ReactNode;
  showCompare?: boolean;
  className?: string;
}) {
  const real = gate !== null && !placeholder;
  return (
    <Panel aria-labelledby={headingId} className={className}>
      <PanelHeader
        id={headingId}
        title={title}
        description="Independent checks: rules with no AI, then a separate model that never saw the original."
        badges={badges}
      />
      {!real ? (
        <PanelBody>
          <div aria-live="polite" className="flex items-start gap-2.5">
            <StatusIcon status="not_checked" className="mt-0.5" />
            <div className="min-w-0">
              <p className="text-[0.8125rem] font-medium text-ink">{gate !== null ? "Placeholder response" : "Not checked yet"}</p>
              <p className="mt-0.5 text-[0.8125rem] leading-5 text-steel">
                {gate !== null ? "Placeholder (fixture): the server returned sample data, not a real check. No result or model is shown." : emptyText}
              </p>
            </div>
          </div>
        </PanelBody>
      ) : (
        <GateResultBody key={gate.textHash + gate.checkedAt} gate={gate} edited={edited} languageName={languageName} showCompare={showCompare} />
      )}
    </Panel>
  );
}

function GateResultBody({ gate, edited, languageName, showCompare }: { gate: GateResult; edited: boolean; languageName: string; showCompare: boolean }) {
  // Failures first and open; could-not-run rows in one group (open when they are the reason a person must decide); passed groups collapsed.
  const groups = orderedGroups(gate.checks);
  const [open, setOpen] = useState<Set<GateGroupKey>>(() => new Set(groups.filter((g) => g.status === "fail" || (g.key === "not_run" && gate.status === "needs_human")).map((g) => g.key)));
  const t = tally(gate.checks);
  const why = whyBlocked(gate);
  const notRun = couldNotRunSummary(gate.checks);
  const attention = groups.filter((g) => g.status !== "pass");
  const passedGroups = groups.filter((g) => g.status === "pass");
  const passedCount = passedGroups.reduce((n, g) => n + g.checks.length, 0);
  const [passOpen, setPassOpen] = useState(false);

  const toggle = (key: GateGroupKey) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const reveal = (id: CheckId) => {
    const row = gate.checks.find((c) => c.id === id);
    const key = row ? shownGroupOf(row) : "other";
    setOpen((prev) => new Set(prev).add(key));
    if (passedGroups.some((g) => g.key === key)) setPassOpen(true);
    // After the group has opened.
    requestAnimationFrame(() => {
      const el = document.getElementById(`check-${id}`);
      el?.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      el?.focus({ preventScroll: true });
    });
  };

  const renderGroup = (g: (typeof groups)[number]) => {
            const isOpen = open.has(g.key);
            return (
              <li key={g.key} data-group={g.key} data-group-status={g.status}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={`group-${g.key}`}
                  onClick={() => toggle(g.key)}
                  className={cn("flex w-full items-center gap-2.5 px-4 py-2 text-left text-[0.8125rem] outline-offset-[-2px] hover:bg-well/60", g.status === "fail" && "bg-glow hover:bg-glow")}
                >
                  <StatusIcon status={g.status} />
                  <span className="min-w-0 flex-1">
                    <span className="font-medium text-ink">{g.label}</span>
                    {g.question ? <span className="ml-2 hidden text-xs text-steel sm:inline">{g.question}</span> : null}
                  </span>
                  <span className={cn("shrink-0 text-xs font-semibold", WORD_TONE[g.status])}>{g.word}</span>
                  <ChevronRight aria-hidden className={cn("size-3.5 shrink-0 text-steel transition-transform duration-fast", isOpen && "rotate-90")} />
                </button>
                {isOpen ? (
                  <ul id={`group-${g.key}`} aria-label={`${g.label} checks`} className="divide-y divide-hairline border-t border-hairline bg-canvas/40">
                    {g.checks.map((c) => {
                      const lines = detailLines(c.detail);
                      return (
                        <VerificationRow
                          key={c.id}
                          status={rowStatus(c)}
                          label={
                            <span id={`check-${c.id}`} tabIndex={-1} className="rounded outline-offset-2">
                              {c.label}
                            </span>
                          }
                          reason={humanizeText(c.reason)}
                          layer={LAYER_TAG[c.layer]}
                          className="pl-6"
                        >
                          {lines.length > 0 ? (
                            <dl className="space-y-1">
                              {lines.map((l) => (
                                <div key={l.label}>
                                  <dt className="inline text-steel">{l.label}: </dt>
                                  <dd className="inline text-ink">{l.value}</dd>
                                </div>
                              ))}
                            </dl>
                          ) : null}
                        </VerificationRow>
                      );
                    })}
                  </ul>
                ) : null}
              </li>
            );
  };

  return (
    <div>
      {edited ? (
        <p role="status" className="flex items-start gap-2 border-b border-hairline bg-hazard/[0.06] px-4 py-2.5 text-[0.8125rem] leading-5 text-ink">
          <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-hazard" />
          <span>
            These results are for version <span className="mono text-xs">{shortHash(gate.textHash)}</span>, before your edit. Check the edited text to get new results.
          </span>
        </p>
      ) : null}

      <div className={cn(edited && "opacity-55")}>
        {/* Verdict */}
        <div className="space-y-2.5 px-4 pt-3.5 pb-3" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {edited ? (
              <StatusBadge status="not_checked" size="md">
                Not checked (edited)
              </StatusBadge>
            ) : (
              <span data-testid="gate-verdict" data-gate-status={gate.status}>
                <StatusBadge status={GATE_STATUS_KIND[gate.status]} size="md">
                  {COPY.statusLabels[gate.status]}
                </StatusBadge>
              </span>
            )}
            <p className="mono text-[0.6875rem] text-steel" data-testid="gate-tally">
              <span className={t.passed > 0 ? "text-ink" : undefined}>{t.passed}</span> passed
              {" · "}
              <span className={t.failed > 0 ? "text-crimson" : undefined}>{t.failed}</span> failed
              {t.warned > 0 ? (
                <>
                  {" · "}
                  <span className="text-hazard">{t.warned}</span> {t.warned === 1 ? "warning" : "warnings"}
                </>
              ) : null}
              {t.couldNotRun > 0 ? (
                <>
                  {" · "}
                  <span className="text-hazard">{t.couldNotRun}</span> could not run
                </>
              ) : null}
            </p>
          </div>
          {gate.status === "passed_automated" && !edited ? (
            <p className="text-xs leading-[1.125rem] text-steel">
              Every check that ran passed{t.warned > 0 ? `, with ${t.warned} ${t.warned === 1 ? "warning" : "warnings"}` : ""}. Passing automated checks is not a guarantee of safety: a person
              who reads {languageName} still has to approve this exact text.
            </p>
          ) : null}
          {gate.status !== "passed_automated" && gate.rulesOnlyStatus !== gate.status ? (
            <p className="text-xs text-steel">Rules alone said: {COPY.statusLabels[gate.rulesOnlyStatus]}.</p>
          ) : null}
        </div>

        {/* Why blocked: plain language, each reason jumps to its row */}
        {why && why.reasons.length > 0 ? (
          <section
            aria-labelledby="why-h"
            data-testid="why-blocked"
            className={cn("mx-4 mb-3 rounded-lg border px-3 py-2.5", gate.status === "failed" ? "border-crimson/45 bg-glow" : "border-hazard/40 bg-hazard/[0.06]")}
          >
            <h3 id="why-h" className="text-[0.8125rem] font-semibold text-ink">
              {why.title}
            </h3>
            <p className="mt-0.5 text-xs leading-[1.125rem] text-steel">{why.summary}</p>
            <ul className="mt-2 space-y-1.5">
              {why.reasons.map((r) => {
                const copy = WHY_COPY[r.id];
                return (
                  <li key={r.id} data-why={r.id} className="flex items-start gap-2 text-[0.8125rem] leading-5">
                    <StatusIcon status={r.kind} className="mt-0.5 size-3.5" />
                    <span className="min-w-0 space-y-0.5">
                      <button type="button" onClick={() => reveal(r.id)} className="block rounded text-left font-semibold text-ink underline decoration-hairline underline-offset-[3px] hover:decoration-ink">
                        {copy?.headline ?? r.label}
                      </button>
                      <span className="block text-xs leading-[1.125rem] text-steel">
                        <span className="text-ink/80">{r.label}:</span> {r.reason}
                      </span>
                      {copy && r.kind === "fail" ? <span className="block text-xs leading-[1.125rem] text-ink">What to do: {copy.action}</span> : null}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}

        {notRun ? (
          why && why.reasons.some((r) => r.kind === "could_not_run") ? (
            <p data-testid="could-not-run-summary" className="mx-4 mb-3 text-xs leading-[1.125rem] text-steel">
              {notRun}
            </p>
          ) : (
            <p data-testid="could-not-run-summary" className="mx-4 mb-3 flex items-start gap-2 rounded-lg border border-hazard/40 bg-hazard/[0.06] px-3 py-2 text-[0.8125rem] leading-5 text-ink">
              <StatusIcon status="could_not_run" className="mt-0.5 size-3.5" />
              <span>{notRun}</span>
            </p>
          )
        ) : null}

        {/* Rows, grouped by fact. Failures, warnings and could-not-run first; every pass folds into one row. */}
        {attention.length > 0 ? (
          <ul aria-label="Checks by fact" className="divide-y divide-hairline border-y border-hairline">
            {attention.map((g) => renderGroup(g))}
          </ul>
        ) : null}
        {passedGroups.length > 0 ? (
          <div className={cn("border-b border-hairline", attention.length === 0 && "border-t")}>
            <button
              type="button"
              aria-expanded={passOpen}
              aria-controls="passed-groups"
              onClick={() => setPassOpen((v) => !v)}
              className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-sm outline-offset-[-2px] transition-colors duration-150 ease-out hover:bg-well/60 motion-reduce:transition-none"
            >
              <StatusIcon status="pass" />
              <span className="min-w-0 flex-1 text-ink">
                <span className="mono tabular-nums">{passedCount}</span> {passedCount === 1 ? "check" : "checks"} passed
              </span>
              <span className="text-xs text-steel">{passOpen ? "Hide" : "Show"}</span>
              <ChevronRight aria-hidden className={cn("size-3.5 shrink-0 text-steel transition-transform duration-150 ease-out motion-reduce:transition-none", passOpen && "rotate-90")} />
            </button>
            <ul id="passed-groups" aria-label="Passed checks by fact" hidden={!passOpen} className="divide-y divide-hairline border-t border-hairline">
              {passedGroups.map((g) => renderGroup(g))}
            </ul>
          </div>
        ) : null}

        {showCompare ? <FactCompare gate={gate} languageName={languageName} onReveal={reveal} /> : null}

        {/* Version and models: one name per model, one time format */}
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 px-4 py-3 text-xs">
          <dt className="text-steel">Version</dt>
          <dd className="mono text-[0.6875rem] text-ink" title={gate.textHash}>
            {shortHash(gate.textHash)}
          </dd>
          <dt className="text-steel">Checked</dt>
          <dd className="mono text-[0.6875rem] text-ink">
            {formatEt(gate.checkedAt)}
            {gate.precomputed ? " · precomputed" : ""}
            {gate.cached ? " · cached" : ""}
          </dd>
          <dt className="text-steel">Writer</dt>
          <dd className="text-ink">
            <ModelName id={gate.modelIds.generator} fallback="none (text typed or pasted)" />
          </dd>
          <dt className="text-steel">Checker</dt>
          <dd className="text-ink">
            <ModelName id={gate.modelIds.verifier} fallback="none (AI check did not run)" />
          </dd>
          {gate.modelIds.extractor && gate.modelIds.extractor !== gate.modelIds.verifier ? (
            <>
              <dt className="text-steel">Fact reader</dt>
              <dd className="text-ink">
                <ModelName id={gate.modelIds.extractor} />
              </dd>
            </>
          ) : null}
        </dl>
      </div>
    </div>
  );
}
