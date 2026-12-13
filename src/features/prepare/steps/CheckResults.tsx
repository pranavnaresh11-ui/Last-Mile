"use client";

import { ChevronRight } from "lucide-react";
import type { CheckResult, GateResult } from "@/contracts";
import { ModelName } from "@/components/common/ModelName";
import { StatusBadge, StatusIcon, type StatusKind } from "@/components/common/StatusBadge";
import { VerificationList, VerificationRow } from "@/components/message/VerificationRow";
import { LAYER_LABEL } from "@/features/verification/logic";
import { cn } from "cn";
import { DRAFT_STATUS_LABEL, bucketChecks, couldNotRunCount, formatEt, plainWords, trimSummary, type DraftState, type DraftStatus } from "../logic";
import { Callout } from "./parts";

const LAYER_TAG: Record<CheckResult["layer"], string> = { source: "Source", rule: "Rule", model: "AI check", export: "Export" };

const STATUS_KIND: Record<DraftStatus, StatusKind> = {
  empty: "not_checked",
  not_checked: "not_checked",
  edited: "not_checked",
  source_changed: "not_checked",
  placeholder: "not_checked",
  passed_automated: "pass",
  passed_unsigned: "warn",
  failed: "fail",
  needs_human: "warn",
};

export function DraftStatusBadge({ status, size = "md" }: { status: DraftStatus; size?: "sm" | "md" }) {
  return (
    <StatusBadge status={STATUS_KIND[status]} size={size}>
      {DRAFT_STATUS_LABEL[status]}
    </StatusBadge>
  );
}

const rowId = (id: string) => `sim-check-${id}`;

const isList = (v: unknown): v is unknown[] => Array.isArray(v) && v.length > 0;
const text = (v: unknown): string => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");

/** The parts of a check's detail a reader can use, in words. Unknown shapes are left out rather than dumped as JSON. */
function CheckDetail({ check, lang }: { check: CheckResult; lang: string }) {
  const d = check.detail ?? {};
  const lines: React.ReactNode[] = [];
  if (isList(d.missing)) {
    lines.push(
      <div key="missing">
        <p className="font-medium text-ink">Missing</p>
        <ul className="list-disc pl-4">
          {d.missing.map((m, i) => {
            if (typeof m === "string") return <li key={i}>{plainWords(m)}</li>;
            const o = m as { en?: unknown; target?: unknown };
            return (
              <li key={i}>
                &ldquo;{text(o.en)}&rdquo;, expected as <span lang={lang} className="text-ink">{text(o.target)}</span>
              </li>
            );
          })}
        </ul>
      </div>,
    );
  }
  if (isList(d.kept)) lines.push(<p key="kept">Kept: {d.kept.map((k) => plainWords(text(k))).join(", ")}.</p>);
  if (typeof d.found === "number" && typeof d.required === "number") lines.push(<p key="neg">Negation words found: <span className="mono text-ink">{d.found}</span>, needed: <span className="mono text-ink">{d.required}</span>.</p>);
  if (isList(d.source) || isList(d.back)) {
    lines.push(
      <p key="sb">
        In the English: {isList(d.source) ? d.source.map(text).join("; ") : "none"}. In the back-translation: {isList(d.back) ? d.back.map(text).join("; ") : "none"}.
      </p>,
    );
  }
  if (isList(d.added)) lines.push(<p key="added">Added: {d.added.map(text).join("; ")}.</p>);
  if (isList(d.uncertainties)) lines.push(<p key="unc">Unclear to the checker: {d.uncertainties.map(text).join("; ")}.</p>);
  if (typeof d.cut === "string" && d.cut) lines.push(<p key="cut">A phone would cut off: <span lang={lang} className="text-ink">{d.cut}</span></p>);
  if (lines.length === 0) return null;
  return <div className="space-y-1.5">{lines}</div>;
}

function Row({ check, status, lang, defaultOpen = false }: { check: CheckResult; status: "pass" | "fail" | "warn" | "skipped"; lang: string; defaultOpen?: boolean }) {
  const detail = <CheckDetail check={check} lang={lang} />;
  const hasDetail = Boolean(check.detail && (isList(check.detail.missing) || isList(check.detail.kept) || typeof check.detail.found === "number" || isList(check.detail.source) || isList(check.detail.back) || isList(check.detail.added) || isList(check.detail.uncertainties) || (typeof check.detail.cut === "string" && check.detail.cut)));
  return (
    <VerificationRow status={status} label={<span id={rowId(check.id)}>{check.label}</span>} reason={plainWords(check.reason)} layer={LAYER_TAG[check.layer]} defaultOpen={defaultOpen}>
      {hasDetail ? detail : undefined}
    </VerificationRow>
  );
}

/**
 * The gate result for a simulated draft. Failures first and open; checks that could not run are grouped by
 * reason and never counted as passed; passed checks are collapsed. Every status is an icon and a word.
 */
export function CheckResults({ draft, status, languageName, lang }: { draft: DraftState; status: DraftStatus; languageName: string; lang: string }) {
  const gate: GateResult | null = draft.gate;
  if (!gate) return null;
  if (status === "placeholder") {
    return <Callout tone="info" title="No result">The server returned placeholder data, not a real check, so no result is shown.</Callout>;
  }
  if (status === "edited" || status === "source_changed") {
    return (
      <Callout tone="warn" title={status === "edited" ? "The text changed after the last check" : "The scenario changed after the last check"}>
        <p>The earlier result no longer describes this draft, so it is hidden. Run the checks again.</p>
      </Callout>
    );
  }
  const b = bucketChecks(gate.checks);
  const notRun = couldNotRunCount(b);
  const trim = trimSummary(draft.trimReport);
  const focusRow = (id: string) => {
    const el = document.getElementById(rowId(id));
    el?.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };

  return (
    <div className="space-y-4" data-testid="sim-results">
      <div className={cn("rounded-lg border px-3 py-3", status === "failed" ? "border-crimson/45 bg-glow" : status === "passed_automated" ? "border-sage/40 bg-sage/[0.07]" : "border-hazard/40 bg-hazard/[0.07]")}>
        <div className="flex flex-wrap items-center gap-2">
          <DraftStatusBadge status={status} />
          <span className="text-xs text-steel">Simulated draft: it cannot be exported.</span>
        </div>
        <p className="mono mt-2 text-[0.6875rem] leading-4 text-steel">
          {b.failed.length} failed · {b.warned.length} {b.warned.length === 1 ? "warning" : "warnings"} · {notRun} could not run · {b.passed.length} passed · {b.skipped.length} not applicable
        </p>
        {status === "passed_automated" ? <p className="mt-1.5 text-xs leading-4 text-steel">Passing automated checks is not a guarantee of safety. A person who reads {languageName} should still review it.</p> : null}
        {status === "passed_unsigned" ? <p className="mt-1.5 text-xs leading-4 text-steel">The checks passed, but this server did not sign the result (no signing key is set), so it is not shown as a signed pass.</p> : null}
      </div>

      {b.failed.length > 0 ? (
        <Callout tone="fail" title="Why this draft is blocked" data-testid="why-blocked">
          <ul className="space-y-1.5">
            {b.failed.map((c) => (
              <li key={c.id}>
                <button type="button" onClick={() => focusRow(c.id)} className="rounded text-left font-medium text-ink underline decoration-crimson/60 underline-offset-2 hover:decoration-crimson">
                  {c.label}
                </button>
                <span className="block">{plainWords(c.reason)}</span>
              </li>
            ))}
          </ul>
        </Callout>
      ) : null}
      {status === "needs_human" ? (
        <Callout tone="warn" title="Why a person must review this draft">
          {notRun > 0 ? (
            <p>
              {notRun} {notRun === 1 ? "check" : "checks"} could not run, so {notRun === 1 ? "it is" : "they are"} not counted as passed. Nothing failed, but the automated result is incomplete.
            </p>
          ) : (
            <p>Nothing failed, but the automated checks did not reach a clear pass. {draft.note ?? ""}</p>
          )}
        </Callout>
      ) : null}

      {b.failed.length > 0 || b.warned.length > 0 || b.couldNotRun.length > 0 ? (
        <VerificationList label="Checks that need attention">
          {b.failed.map((c) => (
            <Row key={c.id} check={c} status="fail" lang={lang} defaultOpen />
          ))}
          {b.warned.map((c) => (
            <Row key={c.id} check={c} status="warn" lang={lang} />
          ))}
          {b.couldNotRun.map((g) => (
            <VerificationRow
              key={g.reason}
              status="could_not_run"
              label={`${g.checks.length} ${g.checks[0]?.layer === "model" ? "AI" : ""} ${g.checks.length === 1 ? "check" : "checks"}`.replace(/\s+/g, " ")}
              reason={`${plainWords(g.reason.charAt(0).toUpperCase() + g.reason.slice(1)).replace(/\.$/, "")}. Not counted as passed.`}
              layer={g.checks[0] ? LAYER_TAG[g.checks[0].layer] : undefined}
            >
              <ul className="list-disc pl-4">
                {g.checks.map((c) => (
                  <li key={c.id}>{c.label}</li>
                ))}
              </ul>
            </VerificationRow>
          ))}
        </VerificationList>
      ) : null}

      {b.passed.length > 0 ? (
        <details className="group/passed rounded-lg border border-hairline">
          <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 text-[0.8125rem] [&::-webkit-details-marker]:hidden">
            <ChevronRight aria-hidden className="size-3.5 text-steel transition-transform duration-fast group-open/passed:rotate-90" />
            <StatusIcon status="pass" />
            <span className="font-medium text-ink">
              {b.passed.length} {b.passed.length === 1 ? "check" : "checks"} passed
            </span>
            <span className="ml-auto text-xs text-steel">Show</span>
          </summary>
          <ul aria-label="Checks that passed" className="divide-y divide-hairline border-t border-hairline">
            {b.passed.map((c) => (
              <Row key={c.id} check={c} status="pass" lang={lang} />
            ))}
          </ul>
        </details>
      ) : null}
      {b.skipped.length > 0 ? (
        <details className="group/skipped rounded-lg border border-hairline">
          <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 text-[0.8125rem] [&::-webkit-details-marker]:hidden">
            <ChevronRight aria-hidden className="size-3.5 text-steel transition-transform duration-fast group-open/skipped:rotate-90" />
            <StatusIcon status="skipped" />
            <span className="font-medium text-ink">
              {b.skipped.length} not applicable to this text
            </span>
            <span className="ml-auto text-xs text-steel">Show</span>
          </summary>
          <ul aria-label="Checks that did not apply" className="divide-y divide-hairline border-t border-hairline">
            {b.skipped.map((c) => (
              <Row key={c.id} check={c} status="skipped" lang={lang} />
            ))}
          </ul>
        </details>
      ) : null}

      {gate.backTranslation ? (
        <figure className="rounded-lg border border-hairline bg-well/50 p-3">
          <figcaption className="eyebrow mb-1.5">Back-translation by the checking model</figcaption>
          <p className="text-[0.8125rem] leading-5 text-ink">{gate.backTranslation}</p>
          <p className="mt-1.5 text-xs leading-4 text-steel">{LAYER_LABEL.model}. Read it against the English above; wording can differ and still be correct.</p>
        </figure>
      ) : null}

      {trim && (trim.kept.length > 0 || trim.dropped.length > 0) ? (
        <p className="text-xs leading-5 text-steel">
          <span className="font-medium text-ink">Shortening:</span> kept {trim.kept.join(", ") || "nothing"}; dropped {trim.dropped.join(", ") || "nothing"}.
        </p>
      ) : null}

      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs text-steel">
        <dt>Checked</dt>
        <dd className="mono text-[0.6875rem] text-ink">
          {formatEt(gate.checkedAt)}
          {gate.precomputed ? " · precomputed" : ""}
        </dd>
        <dt>Written by</dt>
        <dd className="text-ink">
          <ModelName id={gate.modelIds.generator} fallback={draft.kind === "fcc" ? "FCC (official template, not a model)" : draft.kind === "own" || draft.edited ? "a person (typed or edited here)" : "not recorded"} />
        </dd>
        <dt>Checked by</dt>
        <dd className="text-ink">
          <ModelName id={gate.modelIds.verifier} fallback="rule checks only (no checking model ran)" />
        </dd>
        <dt>Text hash</dt>
        <dd className="mono text-[0.6875rem] text-ink">{gate.textHash.slice(0, 12)}</dd>
      </dl>
    </div>
  );
}
