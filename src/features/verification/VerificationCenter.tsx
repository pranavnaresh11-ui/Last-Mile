"use client";

import { COPY, type Format, type Glossary, type LanguageConfig } from "@/contracts";
import { LimitationNote } from "@/components/common/LimitationNote";
import { StatusPill } from "@/components/common/StatusPill";
import type { SupportBadge } from "@/core/metrics";
import { SupportBadgeText } from "@/features/support/SupportBadgeText";
import { isEdited, isPlaceholderGate, pillStatus, shortHash, type StudioState } from "@/features/studio/logic";
import { cn } from "cn";
import { CheckRows } from "./CheckRows";
import { couldNotRunSummary, highlight, mismatchedBackFacts } from "./logic";
import { NaiveVsVerified } from "./NaiveVsVerified";
import { ModelName } from "@/components/common/ModelName";
import { SecondBackTranslatorPanel } from "@/features/backtranslator/SecondBackTranslatorPanel";

export function VerificationCenter({
  state,
  sourceText,
  languageName,
  badge,
  config,
  glossary,
  mode,
  alertId,
  format,
}: {
  state: StudioState;
  sourceText: string;
  languageName: string;
  badge: SupportBadge;
  config: LanguageConfig | null;
  glossary: Glossary | null;
  mode: "live" | "demo";
  alertId: string;
  format: Format;
}) {
  const gate = state.gate;
  const real = gate !== null && !isPlaceholderGate(gate);
  const edited = isEdited(state);
  const mismatched = real ? mismatchedBackFacts(gate.sourceFacts, gate.backFacts) : [];
  const attempts = state.compose?.attempts ?? [];

  return (
    <section aria-labelledby="vc-h" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="vc-h" className="text-lg font-semibold">Verification Center</h2>
        <SupportBadgeText badge={badge} prefix={`${languageName} support:`} />
      </div>

      {!real ? (
        <p className="rounded-lg border border-border bg-card p-4 text-sm text-muted-foreground">
          {gate !== null
            ? "Placeholder (fixture): the server returned sample data, not a real check. No result or model is shown."
            : "No checks have run on this text yet."}
        </p>
      ) : (
        <div className={cn("space-y-4", edited && "opacity-60")}>
          {edited ? (
            <LimitationNote>These results are for the text before your edit. Check the edited text to get new results.</LimitationNote>
          ) : null}
          <div className="flex flex-wrap items-center gap-3" aria-live="polite">
            <StatusPill status={pillStatus(state)} />
            <span className="tabular text-xs text-muted-foreground">
              Text hash {shortHash(gate.textHash)} · generator <ModelName id={gate.modelIds.generator} /> · checker <ModelName id={gate.modelIds.verifier} /> · fact
              extractor <ModelName id={gate.modelIds.extractor} />
              {gate.precomputed ? " · precomputed" : ""}
            </span>
          </div>
          {gate.status !== "passed_automated" && gate.rulesOnlyStatus !== gate.status ? (
            <p className="text-xs text-muted-foreground">Rules alone said: {COPY.statusLabels[gate.rulesOnlyStatus]}.</p>
          ) : null}

          {couldNotRunSummary(gate.checks) ? (
            <p data-testid="could-not-run-summary" className="rounded-md border border-lm-warning/50 bg-lm-warning/5 px-3 py-2 text-sm">
              {couldNotRunSummary(gate.checks)}
            </p>
          ) : null}
          <CheckRows checks={gate.checks} />

          <div className="grid gap-3 md:grid-cols-3">
            <figure className="space-y-1 rounded-md border border-border p-3">
              <figcaption className="text-xs font-semibold text-muted-foreground">Original English</figcaption>
              <p className="text-sm whitespace-pre-wrap">{sourceText}</p>
            </figure>
            <figure className="space-y-1 rounded-md border border-border p-3">
              <figcaption className="text-xs font-semibold text-muted-foreground">Checked text ({languageName})</figcaption>
              <p lang={gate.languageCode} className="text-sm whitespace-pre-wrap">{gate.candidateText}</p>
            </figure>
            <figure className="space-y-1 rounded-md border border-border p-3">
              <figcaption className="text-xs font-semibold text-muted-foreground">Back-translation (English, machine)</figcaption>
              {gate.backTranslation ? (
                <p className="text-sm whitespace-pre-wrap">
                  {highlight(gate.backTranslation, mismatched).map((s, i) =>
                    s.mark ? (
                      <mark key={i} className="rounded bg-lm-severity/25 px-0.5 text-foreground" title="Does not match the original">
                        {s.text}
                      </mark>
                    ) : (
                      <span key={i}>{s.text}</span>
                    ),
                  )}
                </p>
              ) : (
                <p className="text-sm text-muted-foreground">No back-translation (the AI check did not run).</p>
              )}
              {mismatched.length > 0 ? <p className="text-xs text-lm-severity">Highlighted: facts that do not match the original.</p> : null}
            </figure>
          </div>
          <SecondBackTranslatorPanel key={gate.textHash} gate={gate} idPrefix="vc-bt2" />

          {attempts.length > 1 ? (
            <section aria-labelledby="att-h" className="space-y-2">
              <h3 id="att-h" className="text-base font-semibold">Attempts ({attempts.length})</h3>
              <ol className="space-y-2">
                {attempts.map((a) => {
                  const failed = a.gate.checks.filter((c) => c.status === "fail");
                  return (
                    <li key={a.attempt} className="rounded-md border border-border p-3 text-sm">
                      <p className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">Attempt {a.attempt}</span>
                        <StatusPill status={a.gate.status} className="text-xs" />
                      </p>
                      <p lang={a.gate.languageCode} className="mt-1 whitespace-pre-wrap">{a.candidateText}</p>
                      {failed.length > 0 ? (
                        <ul className="mt-1 list-disc pl-5 text-xs text-lm-severity">
                          {failed.map((c) => (
                            <li key={c.id}>
                              {c.label}: {c.reason}
                            </li>
                          ))}
                        </ul>
                      ) : null}
                      {a.feedbackGiven.length > 0 ? (
                        <p className="mt-1 text-xs text-muted-foreground">Feedback given to this attempt: {a.feedbackGiven.join(" ")}</p>
                      ) : null}
                    </li>
                  );
                })}
              </ol>
            </section>
          ) : null}
        </div>
      )}

      <NaiveVsVerified
        key={real && !edited ? gate.textHash : "none"}
        passed={real && !edited ? gate : null}
        config={config}
        glossary={glossary}
        mode={mode}
        alertId={alertId}
        format={format}
      />
    </section>
  );
}
