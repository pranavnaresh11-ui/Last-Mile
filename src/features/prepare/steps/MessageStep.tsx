"use client";

import Link from "next/link";
import { ArrowRight, Ban, ChevronRight, ExternalLink, Loader2 } from "lucide-react";
import { useEffect, useId, useMemo, useRef } from "react";
import { COPY, type Format, type LanguageInfo } from "@/contracts";
import { countText, getFormatLimit } from "@/core/limits";
import { DemoBadge } from "@/components/common/DemoBadge";
import { ErrorState } from "@/components/common/ErrorState";
import { LoadingLines } from "@/components/common/LoadingRows";
import { SegmentedControl } from "@/components/common/SegmentedControl";
import { CharCounter } from "@/components/message/CharCounter";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { routes } from "@/lib/routes";
import { cn } from "cn";
import { hazardLabel, type HazardKey } from "../config";
import { SOURCE_SHORT, isCurrent, type DraftSourceKind, type DraftSourceOption, type DraftState, type DraftStatus } from "../logic";
import { CheckResults, DraftStatusBadge } from "./CheckResults";
import { DesignPreview } from "./DesignPreview";
import { Callout, SimulatedTag, StepSection } from "./parts";

const FORMAT_OPTIONS: { value: Format; label: string }[] = [
  { value: "wea360", label: "Phone 360" },
  { value: "wea90", label: "Phone 90" },
  { value: "sms", label: "SMS" },
  { value: "radio", label: "Radio" },
  { value: "flyer", label: "Flyer" },
];

const PREPARE_LABEL: Record<Exclude<DraftSourceKind, "own">, string> = {
  ai: "Write a draft and check it",
  fcc: "Load the FCC text and check it",
  example: "Load the example and its checks",
};

const UNIT_WORD = { characters: "characters", segments: "SMS segments", seconds: "seconds (estimated)" } as const;

export function MessageStep({
  languages,
  languagesLoading,
  languagesError,
  language,
  onLanguage,
  format,
  onFormat,
  hazard,
  areaName,
  scenarioSource,
  exampleSource,
  sources,
  sourceKind,
  onSourceKind,
  draft,
  status,
  busy,
  error,
  errorTitle,
  onPrepare,
  onEdit,
  onCheck,
  onClear,
  resultSeq,
  demoAlertId,
  onNext,
}: {
  languages: LanguageInfo[] | undefined;
  languagesLoading: boolean;
  languagesError: unknown;
  language: LanguageInfo | null;
  onLanguage: (code: string) => void;
  format: Format;
  onFormat: (f: Format) => void;
  hazard: HazardKey;
  areaName: string;
  /** The scenario's English sample warning. */
  scenarioSource: string;
  /** The Ida replay's English warning, shown when the draft on screen is the Ida example. */
  exampleSource: string | null;
  sources: DraftSourceOption[];
  sourceKind: DraftSourceKind;
  onSourceKind: (k: DraftSourceKind) => void;
  draft: DraftState;
  status: DraftStatus;
  busy: "prepare" | "check" | null;
  error: unknown;
  errorTitle: string;
  onPrepare: () => void;
  onEdit: (text: string) => void;
  onCheck: () => void;
  onClear: () => void;
  /** Bumps each time a server result arrives, so the result scrolls into view. */
  resultSeq: number;
  demoAlertId: string | null;
  onNext: () => void;
}) {
  const uid = useId();
  const resultRef = useRef<HTMLDivElement | null>(null);
  const seenSeq = useRef(resultSeq);
  useEffect(() => {
    if (resultSeq === seenSeq.current) return;
    seenSeq.current = resultSeq;
    resultRef.current?.scrollIntoView({ block: "nearest", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [resultSeq]);

  const localCount = useMemo(() => countText(draft.text, format), [draft.text, format]);

  if (languagesError) return <ErrorState error={languagesError} title="Supported languages could not be loaded" />;
  if (languagesLoading || !languages) return <LoadingLines lines={5} />;
  if (!language) return <Callout tone="info" title="Nothing to draft in yet">No language has sourced word lists yet, so no draft can be checked.</Callout>;

  const selected = sources.find((s) => s.kind === sourceKind) ?? sources[sources.length - 1]!;
  const onExample = draft.basis === "example" && draft.text.trim() !== "";
  const english = onExample ? exampleSource : scenarioSource;
  // The server's count for the exact text it checked; the same rules locally while typing.
  const count = isCurrent(status) && draft.gate && draft.gate.format === format ? draft.gate.charCount : localCount;
  const canCheck = draft.text.trim() !== "" && !isCurrent(status) && (onExample ? Boolean(demoAlertId) : scenarioSource !== "");
  const officialFailed = draft.kind === "fcc" && !draft.edited && status === "failed";

  return (
    <div className="space-y-6">
      <StepSection title="What to draft">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <SegmentedControl
            label="Language"
            value={language.code}
            onChange={onLanguage}
            options={languages.map((l) => ({ value: l.code, label: l.name }))}
          />
          <SegmentedControl label="Format" value={format} onChange={onFormat} options={FORMAT_OPTIONS} />
        </div>
        <p className="text-xs leading-4 text-steel">{getFormatLimit(format).note}</p>
        <details className="group/src rounded-lg border border-hairline" open>
          <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 px-3 py-2 text-xs font-medium text-ink [&::-webkit-details-marker]:hidden">
            <ChevronRight aria-hidden className="size-3.5 text-steel transition-transform duration-fast group-open/src:rotate-90" />
            English the checks compare against
            {onExample ? <DemoBadge size="xs" /> : <SimulatedTag>Simulated</SimulatedTag>}
          </summary>
          <div className="border-t border-hairline px-3 py-2.5">
            <p className="text-[0.8125rem] leading-5 whitespace-pre-wrap text-ink">{english || "No English text is available for this hazard."}</p>
            <p className="mt-1.5 text-xs leading-4 text-steel">
              {onExample
                ? "The Hurricane Ida flash flood warning from the replay (2021, New York City). The example draft below was written for it, not for this scenario."
                : `Sample ${hazardLabel(hazard).toLowerCase()} built from the official FCC template. Not a National Weather Service message.`}
            </p>
          </div>
        </details>
      </StepSection>

      <StepSection title="Where the draft comes from" description="Pick one. Anything that cannot be used right now says why.">
        <div role="radiogroup" aria-label="Draft source" className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {sources.map((s) => {
            const active = s.kind === sourceKind;
            return (
              <label
                key={s.kind}
                data-source={s.kind}
                data-available={s.available}
                className={cn(
                  "flex gap-2.5 rounded-lg border px-3 py-2.5 has-focus-visible:outline-2 has-focus-visible:outline-signal",
                  s.available ? "cursor-pointer" : "cursor-not-allowed",
                  active ? "border-signal/60 bg-signal/[0.08]" : "border-hairline",
                  s.available && !active && "hover:bg-well/70",
                )}
              >
                <input
                  type="radio"
                  name={`${uid}-source`}
                  className="mt-0.5 size-3.5 shrink-0 accent-[var(--lm-signal)]"
                  checked={active}
                  disabled={!s.available}
                  aria-describedby={`${uid}-src-${s.kind}`}
                  onChange={() => onSourceKind(s.kind)}
                />
                <span className="min-w-0">
                  <span className={cn("flex flex-wrap items-center gap-1.5 text-[0.8125rem] leading-4 font-medium", s.available ? "text-ink" : "text-steel")}>
                    {s.label}
                    {s.demo ? <DemoBadge size="xs" /> : null}
                  </span>
                  <span id={`${uid}-src-${s.kind}`} className="mt-1 block text-xs leading-4 text-steel">
                    {s.available ? (
                      s.description
                    ) : (
                      <span className="flex gap-1.5">
                        <Ban aria-hidden className="mt-0.5 size-3 shrink-0 text-hazard" />
                        <span>
                          <span className="font-medium text-ink">Not available. </span>
                          {s.reason}
                        </span>
                      </span>
                    )}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
        {selected.kind === "own" ? (
          <p className="text-xs leading-4 text-steel">Type or paste a {language.name} translation below, then run the checks.</p>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm" onClick={onPrepare} disabled={busy !== null || !selected.available}>
              {busy === "prepare" ? <Loader2 aria-hidden className="animate-spin" /> : null}
              {PREPARE_LABEL[selected.kind]}
            </Button>
            {draft.text.trim() ? <span className="text-xs text-steel">Replaces the text below.</span> : null}
          </div>
        )}
      </StepSection>

      <section aria-labelledby={`${uid}-draft-h`} className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id={`${uid}-draft-h`} className="text-[0.8125rem] leading-5 font-semibold text-ink">
            Draft in {language.name}
          </h2>
          <div aria-live="polite">
            <DraftStatusBadge status={status} />
          </div>
        </div>
        {draft.kind && draft.text.trim() ? (
          <p className="flex flex-wrap items-center gap-1.5 text-xs text-steel">
            <SimulatedTag />
            {draft.kind === "example" ? <DemoBadge size="xs" /> : null}
            <span>
              {SOURCE_SHORT[draft.kind]}
              {draft.edited ? ", edited by hand" : ""}
              {draft.kind === "example" ? ": precomputed for the Ida replay, not for this scenario" : ""}
            </span>
          </p>
        ) : null}
        <Textarea
          value={draft.text}
          onChange={(e) => onEdit(e.target.value)}
          lang={language.code}
          rows={5}
          maxLength={2000}
          aria-labelledby={`${uid}-draft-h`}
          aria-describedby={`${uid}-draft-help`}
          placeholder={`Load a draft above, or type or paste ${language.name} text to check.`}
          className="min-h-28 bg-well/60 text-[0.9375rem] leading-relaxed text-ink md:text-[0.9375rem]"
        />
        <CharCounter used={count.measured} limit={count.limit} unit={UNIT_WORD[count.unit]} encoding={draft.text ? count.encoding : undefined} />
        <p id={`${uid}-draft-help`} className="text-xs leading-4 text-steel">
          Any edit clears the checks. {COPY.charLimitNote}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant={selected.kind === "own" || draft.text.trim() ? "default" : "outline"} onClick={onCheck} disabled={busy !== null || !canCheck}>
            {busy === "check" ? <Loader2 aria-hidden className="animate-spin" /> : null}
            Check this text
          </Button>
          <Button size="sm" variant="ghost" onClick={onClear} disabled={busy !== null || draft.text === ""}>
            Clear draft
          </Button>
          {isCurrent(status) ? <span className="text-xs text-steel">Checked. Edit the text to check again.</span> : null}
        </div>
        {error ? <ErrorState error={error} title={errorTitle} /> : null}
      </section>

      <div ref={resultRef} className="scroll-mt-4 space-y-4" aria-live="polite">
        {officialFailed ? (
          <Callout tone="info" title="This is the FCC's official translation, not a Last Mile draft">
            <p>
              Where it fails a check here, the official wording differs from this app&apos;s word lists or rules. It is reported as measured, not as an error in the FCC text. A person who reads {language.name} should judge it.
            </p>
          </Callout>
        ) : null}
        {draft.gate ? (
          <StepSection title="Automated checks" description="Run on the server for exactly this text. Rules need no AI; the AI checks use a separate model that never sees the English.">
            <CheckResults draft={draft} status={status} languageName={language.name} lang={language.code} />
            {draft.note && isCurrent(status) ? <p className="text-xs leading-4 text-steel">{draft.note}</p> : null}
          </StepSection>
        ) : null}
      </div>

      <StepSection title="Design preview" description="The same draft as a phone alert, a radio script or a flyer.">
        <DesignPreview text={draft.text} format={format} lang={language.code} languageName={language.name} ttsLang={language.ttsLang} hazard={hazard} areaName={areaName} status={status} />
      </StepSection>

      <div className="space-y-3 border-t border-hairline pt-4">
        <p className="text-[0.8125rem] font-medium text-ink">Simulation drafts cannot be exported.</p>
        <p className="text-xs leading-4 text-steel">
          {COPY.neverSends} Export exists only for a real warning, after the checks pass and a person reviews the exact text.
        </p>
        <div className="flex flex-wrap items-center justify-between gap-2">
          {demoAlertId ? (
            <Link href={routes.translate(demoAlertId, { lang: language.code, format, mode: "demo" })} className="inline-flex items-center gap-1.5 rounded text-xs font-medium text-ink underline decoration-hairline underline-offset-4 hover:decoration-steel">
              Open the Ida replay in Translation &amp; Verification
              <ExternalLink aria-hidden className="size-3" />
            </Link>
          ) : (
            <span />
          )}
          <Button size="sm" variant="outline" onClick={onNext}>
            Review the outcome
            <ArrowRight aria-hidden />
          </Button>
        </div>
      </div>
    </div>
  );
}
