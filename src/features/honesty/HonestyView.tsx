import { COPY, type HarnessMetrics } from "@/contracts";
import { LimitationNote } from "@/components/common/LimitationNote";
import { ablationNarrative } from "@/core/metrics";
import { CatchRateChart } from "./CatchRateChart";
import { Markdown } from "./Markdown";
import { ANSWER_KEY_TEXT, chartRows, CORRUPTION_LABEL, LENGTH_EXPLANATION, measuredLanguages, rateSentence, splitSentence, type FalseAlarmSplit } from "./metricsView";
import { ModelName } from "@/components/common/ModelName";

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="space-y-3">
      <h2 id={id} className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Missing({ what }: { what: string }) {
  return <p className="text-sm text-muted-foreground">{what} has not been written yet.</p>;
}

export function HonestyView({
  metrics,
  metricsProblem,
  falseAlarmSplits = {},
  languageName,
  method,
  competitors,
  sources,
}: {
  metrics: HarnessMetrics | null;
  metricsProblem: string | null;
  /** Per language: the false-alarm split from the per-case harness file (null when unavailable). */
  falseAlarmSplits?: Record<string, FalseAlarmSplit | null>;
  languageName: (code: string) => string;
  method: string | null;
  competitors: string | null;
  sources: string | null;
}) {
  const langs = measuredLanguages(metrics);
  return (
    <div className="mx-auto max-w-4xl space-y-12 py-8">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Honesty Center</h1>
        <p className="text-sm text-muted-foreground">How often our checks catch planted errors, how often they miss, and what they cannot do.</p>
      </header>

      <Section id="measured-h" title="What we measured">
        {metricsProblem ? <LimitationNote>{metricsProblem}</LimitationNote> : null}
        {langs.length === 0 ? (
          <div className="rounded-lg border border-border bg-card p-4">
            <p className="font-medium">Not measured yet.</p>
            <p className="text-sm text-muted-foreground">
              The test lab runs after the real checks go live. Until then there are no catch rates to show, and we do not show sample numbers.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {langs.map((l) => {
              const name = languageName(l.languageCode);
              const full = l.corrupted.overall.fullGate;
              const rules = l.corrupted.overall.rulesOnly;
              const misses = l.misses.filter((m) => m.type !== "clean_false_alarm");
              const falseAlarms = l.misses.filter((m) => m.type === "clean_false_alarm");
              return (
                <article key={l.languageCode} aria-label={name} className="space-y-3 rounded-lg border border-border bg-card p-4">
                  <h3 className="text-base font-semibold">{name}</h3>
                  <ul className="space-y-1 text-base font-medium">
                    <li>{rateSentence("Caught", "seeded errors", full)}</li>
                    <li>Missed {full.n - full.k}.</li>
                    <li>{rateSentence("Wrongly blocked", "clean translations", l.clean.falseAlarms.fullGate) ?? "No clean translations tested."}</li>
                  </ul>
                  <details className="text-sm">
                    <summary className="cursor-pointer text-muted-foreground">More details</summary>
                    <ul className="mt-2 space-y-1">
                      {rateSentence("Rules alone (no AI) caught", "seeded errors", rules) ? (
                        <li className="text-muted-foreground">{rateSentence("Rules alone (no AI) caught", "seeded errors", rules)}</li>
                      ) : null}
                      {falseAlarmSplits[l.languageCode] ? (
                        <li>
                          {splitSentence(falseAlarmSplits[l.languageCode]!)}{" "}
                          {falseAlarmSplits[l.languageCode]!.lengthOnly > 0 ? <span className="text-muted-foreground">{LENGTH_EXPLANATION}</span> : null}
                        </li>
                      ) : null}
                      <li>Needs human review: {l.needsHumanCount}.</li>
                      <li className="text-muted-foreground">Answer key: {ANSWER_KEY_TEXT[l.answerKey]}.</li>
                    </ul>
                    {ablationNarrative(l) ? <p className="mt-2">{ablationNarrative(l)}</p> : null}
                  </details>
                  <CatchRateChart rows={chartRows(l)} title={`${name}: catch rate by error type, full gate vs rules only (95% intervals)`} />
                  {misses.length ? (
                    <details className="text-sm">
                      <summary className="cursor-pointer font-medium">Every miss ({misses.length})</summary>
                      <ul className="mt-2 space-y-2">
                        {misses.map((m) => (
                          <li key={m.caseId} className="rounded-md border border-border p-2">
                            <span className="text-xs text-muted-foreground">{CORRUPTION_LABEL[m.type] ?? m.type} · {m.caseId}</span>
                            <p lang={l.languageCode}>{m.text}</p>
                            <p className="text-xs text-muted-foreground">{m.note}</p>
                          </li>
                        ))}
                      </ul>
                    </details>
                  ) : null}
                  {falseAlarms.length ? (
                    <details className="text-sm">
                      <summary className="cursor-pointer font-medium">Clean translations wrongly blocked ({falseAlarms.length})</summary>
                      <ul className="mt-2 space-y-2">
                        {falseAlarms.map((m) => (
                          <li key={m.caseId} className="rounded-md border border-border p-2">
                            <p lang={l.languageCode}>{m.text}</p>
                            <p className="text-xs text-muted-foreground">{m.note}</p>
                          </li>
                        ))}
                      </ul>
                    </details>
                  ) : null}
                </article>
              );
            })}
            {metrics ? (
              <p className="text-xs text-muted-foreground">
                Run {new Date(metrics.runAt).toUTCString()} · code {metrics.gitSha.slice(0, 7)} · generator <ModelName id={metrics.modelIds.generator} /> · checker{" "}
                <ModelName id={metrics.modelIds.verifier} />
              </p>
            ) : null}
          </div>
        )}
      </Section>

      <Section id="cannot-h" title="What this cannot do">
        <ul className="list-disc space-y-1 pl-5 text-sm">{COPY.limitations.map((x) => <li key={x}>{x}</li>)}</ul>
      </Section>

      <Section id="how-h" title="How it works"><details><summary className="cursor-pointer text-sm text-muted-foreground">Show the full method</summary>{method ? <Markdown source={method} dropTitle shift={1} /> : <Missing what="The method summary" />}</details></Section>

      <Section id="others-h" title="Who else works on this"><details><summary className="cursor-pointer text-sm text-muted-foreground">More details</summary>{competitors ? <Markdown source={competitors} dropTitle shift={1} /> : <Missing what="The comparison table" />}</details></Section>

      <Section id="sources-h" title="Sources"><details><summary className="cursor-pointer text-sm text-muted-foreground">Show all sources</summary>{sources ? <Markdown source={sources} dropTitle shift={1} /> : <Missing what="The sources list" />}</details></Section>
    </div>
  );
}
