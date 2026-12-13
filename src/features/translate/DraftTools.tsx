"use client";

import { useState } from "react";
import { FlaskConical, Loader2 } from "lucide-react";
import { COPY, type AlertSummary, type ComposeResult, type Format, type GateResult, type Glossary, type LanguageConfig } from "@/contracts";
import type { FccTemplate } from "@/core/fcc/fill";
import { ErrorState } from "@/components/common/ErrorState";
import { StatusBadge, StatusIcon } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import { isPlaceholderGate, shortHash } from "@/features/studio/logic";
import { officialTranslation, wordOverlap } from "@/features/studio/officialTemplate";
import { seedNaiveError } from "@/features/verification/logic";
import { useVerify } from "@/hooks/api";
import { GATE_STATUS_KIND, humanizeText, rowStatus, whyBlocked } from "./logic";

function Verdict({ gate }: { gate: Pick<GateResult, "status"> }) {
  return <StatusBadge status={GATE_STATUS_KIND[gate.status]}>{COPY.statusLabels[gate.status]}</StatusBadge>;
}

/** The failing and could-not-run rows of a result, in plain words. Used wherever a second result is shown small. */
function ReasonList({ gate }: { gate: Pick<GateResult, "status" | "checks"> }) {
  const why = whyBlocked(gate);
  if (!why || why.reasons.length === 0) return null;
  return (
    <ul className="space-y-1.5">
      {why.reasons.map((r) => (
        <li key={r.id} data-row-status={r.kind} className="flex items-start gap-2 text-xs leading-[1.125rem]">
          <StatusIcon status={r.kind} className="mt-px size-3.5" />
          <span className="min-w-0">
            <span className="font-medium text-ink">{r.label}</span>
            <span className="text-steel">: {r.reason}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/* ---------- compare with the original ---------- */

export function CompareOriginal({ sourceText, text, lang, languageName }: { sourceText: string; text: string; lang: string; languageName: string }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <figure className="min-w-0">
        <figcaption className="eyebrow mb-1.5">Original English</figcaption>
        <p className="rounded-lg border border-hairline bg-canvas px-3 py-2.5 text-[0.8125rem] leading-[1.6] whitespace-pre-wrap text-ink">{sourceText}</p>
      </figure>
      <figure className="min-w-0">
        <figcaption className="eyebrow mb-1.5">Draft in {languageName}</figcaption>
        <p lang={lang} className="rounded-lg border border-hairline bg-canvas px-3 py-2.5 text-[0.9375rem] leading-[1.6] break-words whitespace-pre-wrap text-ink">
          {text.trim() ? text : <span className="text-[0.8125rem] text-steel">No draft yet.</span>}
        </p>
      </figure>
    </div>
  );
}

/* ---------- attempts ---------- */

export function Attempts({ attempts }: { attempts: ComposeResult["attempts"] }) {
  if (attempts.length === 0) {
    return <p className="text-[0.8125rem] text-steel">No writing attempts yet. They appear here when the writer drafts this message.</p>;
  }
  return (
    <section aria-labelledby="att-h" className="space-y-3">
      <div>
        <h3 id="att-h" className="text-[0.8125rem] font-medium text-ink">
          Attempts ({attempts.length})
        </h3>
        <p className="text-xs leading-[1.125rem] text-steel">The writer gets the failed checks as feedback and tries again, up to three times. Every attempt is kept, including the ones that failed.</p>
      </div>
      <ol className="space-y-2.5">
        {attempts.map((a) => (
          <li key={a.attempt} className="rounded-lg border border-hairline bg-canvas p-3">
            <p className="flex flex-wrap items-center gap-2">
              <span className="text-[0.8125rem] font-medium text-ink">Attempt {a.attempt}</span>
              <Verdict gate={a.gate} />
            </p>
            <p lang={a.gate.languageCode} className="mt-2 text-[0.875rem] leading-[1.55] break-words whitespace-pre-wrap text-ink">
              {a.candidateText}
            </p>
            {a.gate.status !== "passed_automated" ? (
              <div className="mt-2">
                <ReasonList gate={a.gate} />
              </div>
            ) : null}
            {a.feedbackGiven.length > 0 ? (
              <details className="mt-2 text-xs text-steel">
                <summary className="cursor-pointer rounded hover:text-ink">Feedback given to this attempt: {a.feedbackGiven.length} {a.feedbackGiven.length === 1 ? "item" : "items"}</summary>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 leading-[1.125rem]">
                  {a.feedbackGiven.map((f, i) => (
                    <li key={i}>{humanizeText(f)}</li>
                  ))}
                </ul>
              </details>
            ) : null}
          </li>
        ))}
      </ol>
    </section>
  );
}

/* ---------- official FCC translation ---------- */

/**
 * When the FCC has a human translation for this alert type and language, show it beside the draft and let
 * the user run the same gate on it. A failed result gets a framing note: the template is generic, so a
 * difference from this warning is expected and says nothing against the FCC text.
 */
export function OfficialTranslation({
  templates,
  alert,
  mode,
  languageCode,
  languageName,
  config,
  format,
  candidate,
}: {
  templates: FccTemplate[];
  alert: Pick<AlertSummary, "id" | "alertTypeKey" | "senderName" | "areaDesc" | "expires">;
  mode: "live" | "demo";
  languageCode: string;
  languageName: string;
  config: LanguageConfig | null;
  format: Format;
  candidate: string;
}) {
  const verify = useVerify();
  const official = officialTranslation(templates, alert, languageCode);
  if (!official) {
    return <p className="text-[0.8125rem] leading-5 text-steel">The FCC has published no {languageName} template for this alert type, so there is no official translation to compare with.</p>;
  }
  const overlap = candidate.trim() ? wordOverlap(official.text, candidate, config) : null;
  const result = verify.data;
  const placeholder = result ? isPlaceholderGate(result) : false;
  const tooLong = official.text.length > 2000;

  return (
    <section aria-labelledby="fcc-h" className="space-y-3">
      <div>
        <h3 id="fcc-h" className="text-[0.8125rem] font-medium text-ink">
          Official FCC human translation
        </h3>
        <p className="text-xs leading-[1.125rem] text-steel">
          The FCC&apos;s {languageName} template for &ldquo;{official.template.fccTitle}&rdquo;, written by human translators and filled with this alert&apos;s sender, area and expiry.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <figure className="min-w-0">
          <figcaption className="eyebrow mb-1.5">Official FCC translation</figcaption>
          <p lang={languageCode} className="rounded-lg border border-hairline bg-canvas px-3 py-2.5 text-[0.875rem] leading-[1.55] break-words whitespace-pre-wrap text-ink">
            {official.text}
          </p>
        </figure>
        <figure className="min-w-0">
          <figcaption className="eyebrow mb-1.5">Your draft</figcaption>
          <p lang={languageCode} className="rounded-lg border border-hairline bg-canvas px-3 py-2.5 text-[0.875rem] leading-[1.55] break-words whitespace-pre-wrap text-ink">
            {candidate.trim() || <span className="text-[0.8125rem] text-steel">No draft yet.</span>}
          </p>
        </figure>
      </div>
      {overlap && overlap.share !== null ? (
        <p className="text-xs leading-[1.125rem] text-steel">
          Words shared with the official translation: <span className="mono text-ink">{overlap.shared} of {overlap.total}</span> ({Math.floor(overlap.share * 100)}%). A rough reading aid, not a check: different wording can still be correct.
        </p>
      ) : null}
      <Button
        size="sm"
        variant="outline"
        disabled={verify.isPending || tooLong}
        onClick={() => verify.mutate({ alertId: alert.id, sourceText: null, mode, languageCode, format, candidateText: official.text, runModelChecks: true })}
      >
        {verify.isPending ? <Loader2 aria-hidden className="animate-spin" /> : null}
        Check the official translation with the same gate
      </Button>
      {tooLong ? <p className="text-xs text-steel">The official text is longer than the checker accepts (2,000 characters).</p> : null}
      {verify.isError ? <ErrorState error={verify.error} title="The check could not run" /> : null}
      <div aria-live="polite" className="space-y-2">
        {result && placeholder ? <p className="text-xs text-steel">Placeholder response: the server returned sample data, not a real check. No result is shown.</p> : null}
        {result && !placeholder ? (
          <div className="space-y-2.5 rounded-lg border border-hairline bg-canvas p-3" data-testid="official-result">
            <p className="flex flex-wrap items-center gap-2">
              <Verdict gate={result} />
              <span className="mono text-[0.6875rem] text-steel">version {shortHash(result.textHash)}</span>
            </p>
            {result.status !== "passed_automated" ? (
              <p className="rounded-md border border-hazard/40 bg-hazard/[0.06] px-2.5 py-2 text-xs leading-[1.125rem] text-ink">
                <span className="font-semibold">How to read this.</span> The FCC template is a general message for this alert type, not a translation of this warning. Our gate compares it with this
                warning&apos;s own instructions, so it reports whatever the template does not carry over. That is a difference in content, or a false alarm in our checks. It is not evidence that the
                FCC&apos;s translation is wrong.
              </p>
            ) : null}
            <ReasonList gate={result} />
          </div>
        ) : null}
      </div>
    </section>
  );
}

/* ---------- seeded test ---------- */

/**
 * Plants one error (a removed "do not", else a flipped direction) into the text that passed, sends it to the
 * real /api/verify and shows both side by side. The planted side is always labeled as a seeded test.
 */
export function SeededTest({
  passed,
  config,
  glossary,
  mode,
  alertId,
  format,
}: {
  /** The result for the text on screen, only when it is a real, unedited pass. */
  passed: GateResult | null;
  config: LanguageConfig | null;
  glossary: Glossary | null;
  mode: "live" | "demo";
  alertId: string;
  format: Format;
}) {
  const [on, setOn] = useState(false);
  const verify = useVerify();
  const ready = passed !== null && passed.status === "passed_automated" && !isPlaceholderGate(passed) && config !== null;
  const seeded = ready && config ? seedNaiveError(passed.candidateText, config, glossary, passed.sourceFacts) : null;

  const toggle = () => {
    const next = !on;
    setOn(next);
    if (next && seeded && passed) {
      verify.mutate({ alertId, sourceText: null, mode, languageCode: passed.languageCode, format, candidateText: seeded.text, runModelChecks: true });
    }
  };
  const seededGate = verify.data;
  const seededPlaceholder = seededGate ? isPlaceholderGate(seededGate) : false;

  return (
    <section aria-labelledby="naive-h" className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 id="naive-h" className="flex items-center gap-1.5 text-[0.8125rem] font-medium text-ink">
            <FlaskConical aria-hidden className="size-3.5 text-steel" /> Seeded test: one planted error
          </h3>
          <p className="text-xs leading-[1.125rem] text-steel">Removes one &ldquo;do not&rdquo; (or flips one direction) in the text that passed and runs the real checks on it.</p>
        </div>
        <label className="inline-flex items-center gap-2 text-[0.8125rem] text-ink">
          <input type="checkbox" role="switch" checked={on} onChange={toggle} disabled={!ready || !seeded} className="size-4 accent-[var(--lm-signal)]" />
          Show what a single planted error looks like
        </label>
      </div>
      {!ready ? (
        <p className="text-[0.8125rem] text-steel">Available once a text has passed automated checks on the server.</p>
      ) : !seeded ? (
        <p className="text-[0.8125rem] text-steel">No sourced negation word or direction word appears in this text, so no seeded error can be planted.</p>
      ) : null}

      {on && seeded && passed ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <div data-testid="seeded-side" className="min-w-0 space-y-2 rounded-lg border border-dashed border-crimson/60 p-3">
            <p className="text-xs font-semibold text-crimson">{COPY.seededLabel}</p>
            <p className="text-xs leading-[1.125rem] text-steel">{seeded.description}</p>
            <p lang={passed.languageCode} className="rounded-md bg-well px-2.5 py-2 text-[0.875rem] leading-[1.55] break-words whitespace-pre-wrap text-ink">
              {seeded.text}
            </p>
            <div aria-live="polite" className="space-y-2">
              {verify.isPending ? (
                <p className="inline-flex items-center gap-2 text-xs text-steel">
                  <Loader2 aria-hidden className="size-3.5 animate-spin" /> Running the real checks on the seeded text…
                </p>
              ) : verify.isError ? (
                <ErrorState error={verify.error} title="The check could not run" />
              ) : seededGate && seededPlaceholder ? (
                <p className="text-xs text-steel">Placeholder response: the server returned sample data, not a real check, so no result is shown.</p>
              ) : seededGate ? (
                <>
                  <Verdict gate={seededGate} />
                  {seededGate.status === "passed_automated" ? (
                    <p className="text-xs leading-[1.125rem] font-medium text-crimson">The checks missed this planted error. This is a miss, shown as measured.</p>
                  ) : (
                    <ReasonList gate={{ status: seededGate.status, checks: seededGate.checks.filter((c) => rowStatus(c) === "fail" || rowStatus(c) === "warn") }} />
                  )}
                </>
              ) : null}
            </div>
          </div>
          <div className="min-w-0 space-y-2 rounded-lg border border-hairline p-3">
            <p className="text-xs font-semibold text-ink">The text exactly as it passed</p>
            <p className="text-xs leading-[1.125rem] text-steel">Version {shortHash(passed.textHash)}.</p>
            <p lang={passed.languageCode} className="rounded-md bg-well px-2.5 py-2 text-[0.875rem] leading-[1.55] break-words whitespace-pre-wrap text-ink">
              {passed.candidateText}
            </p>
            <Verdict gate={passed} />
          </div>
        </div>
      ) : null}
    </section>
  );
}
