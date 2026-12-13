import Link from "next/link";
import { CircleCheck, CircleX, Minus, UserRound } from "lucide-react";
import { COPY, type GateStatus } from "@/contracts";
import { LimitationNote } from "@/components/common/LimitationNote";
import { ModelName } from "@/components/common/ModelName";
import { PlannedTag } from "@/components/common/PlannedTag";
import { ESTIMATE_COMMAND, formatRate, HARNESS_COMMAND, type Scoreboard, type ScoreRow } from "./scoreboard";

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="space-y-3">
      <h2 id={id} className="text-lg font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Command({ children }: { children: string }) {
  return <pre className="overflow-x-auto rounded-md border border-border bg-muted/40 p-3 text-xs whitespace-pre-wrap break-all">{children}</pre>;
}

const NOT_MEASURED_REASON = {
  missing: "There is no metrics file yet (data/metrics/verification-metrics.json).",
  placeholder: "The metrics file in the repo is a placeholder, not a real run, so it is not shown.",
  empty: "The metrics file has no measured languages.",
} as const;

/** Real gate statuses only (these come from a harness run, never from the browser). */
function StatusWord({ status }: { status: GateStatus | null }) {
  if (status === null)
    return (
      <span className="inline-flex items-center gap-1 text-muted-foreground">
        <Minus aria-hidden className="size-3.5" /> No clean text
      </span>
    );
  const Icon = status === "passed_automated" ? CircleCheck : status === "failed" ? CircleX : UserRound;
  const tone = status === "passed_automated" ? "text-lm-pass" : status === "failed" ? "text-lm-severity" : "text-lm-warning";
  return (
    <span className="inline-flex items-center gap-1">
      <Icon aria-hidden className={`size-3.5 ${tone}`} /> {COPY.statusLabels[status]}
    </span>
  );
}

function Row({ r, languageName }: { r: ScoreRow; languageName: (code: string) => string }) {
  return (
    <tr className="border-b border-border last:border-b-0">
      <th scope="row" className="p-2 text-left align-top font-medium">
        {languageName(r.languageCode)} <span className="text-xs font-normal text-muted-foreground">({r.languageCode})</span>
      </th>
      <td className="p-2 align-top tabular-nums">
        {formatRate(r.cleanPassed)}
        <span className="block text-xs text-muted-foreground">rules only: {formatRate(r.cleanPassedRulesOnly)}</span>
      </td>
      <td className="p-2 align-top tabular-nums">
        {formatRate(r.seededCaught)}
        <span className="block text-xs text-muted-foreground">rules only: {formatRate(r.seededCaughtRulesOnly)}</span>
      </td>
      <td className="p-2 align-top tabular-nums">{r.needsHuman}</td>
      <td className="p-2 align-top tabular-nums">
        {r.translator.kind !== "llm" ? (
          <span className="text-muted-foreground">Not applicable (official text)</span>
        ) : r.drafts ? (
          <>
            {formatRate(r.drafts.passedWhenComposed)}
            <span className="block text-xs text-muted-foreground">{r.drafts.dropped} dropped</span>
          </>
        ) : (
          <span className="text-muted-foreground">Not recorded in this run</span>
        )}
      </td>
    </tr>
  );
}

export function ScoreboardView({
  board,
  metricsProblem,
  languageName,
}: {
  board: Scoreboard;
  metricsProblem: string | null;
  languageName: (code: string) => string;
}) {
  return (
    <div className="mx-auto max-w-5xl space-y-10 py-6">
      <header className="max-w-3xl space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Translator scoreboard</h1>
        <p className="text-sm text-muted-foreground">
          Official FCC templates and the AI translator, scored by the same automated checks on the same English FCC alert templates. Numbers come
          only from the test lab&rsquo;s metrics file, as counts with 95% Wilson intervals.
        </p>
      </header>

      {metricsProblem ? <LimitationNote>{metricsProblem}</LimitationNote> : null}

      {board.state === "not_measured" ? (
        <Section id="status-h" title="Not measured yet">
          <div className="space-y-3 rounded-lg border border-border bg-card p-4">
            <p className="font-medium">Not measured yet.</p>
            <p className="text-sm text-muted-foreground">
              {NOT_MEASURED_REASON[board.reason]} We do not show sample numbers. This page fills in by itself once the test lab&rsquo;s live run writes
              the file. The command (it needs the generator and checker API keys in <code>.env.local</code>):
            </p>
            <Command>{HARNESS_COMMAND}</Command>
            <p className="text-sm text-muted-foreground">To see how many model calls and minutes it would take, without any key or model call:</p>
            <Command>{ESTIMATE_COMMAND}</Command>
          </div>
        </Section>
      ) : (
        <>
          <Section id="board-h" title="Scores by translator">
            {board.groups.map((g) => (
              <article key={g.translator.key} aria-label={g.translator.label} className="space-y-2 rounded-lg border border-border bg-card p-4">
                <h3 className="font-semibold">
                  {g.translator.label}
                  {g.translator.modelId ? (
                    <>
                      {" "}
                      · <ModelName id={g.translator.modelId} />
                    </>
                  ) : null}
                </h3>
                <div className="overflow-x-auto" role="region" tabIndex={0} aria-label={`${g.translator.label} scores`}>
                  <table className="w-full min-w-[40rem] border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-border text-left">
                        <th scope="col" className="p-2 font-medium">Language</th>
                        <th scope="col" className="p-2 font-medium">Clean texts that passed automated checks</th>
                        <th scope="col" className="p-2 font-medium">Seeded errors caught in its texts</th>
                        <th scope="col" className="p-2 font-medium">Clean texts needing human review</th>
                        <th scope="col" className="p-2 font-medium">Drafts that passed when composed</th>
                      </tr>
                    </thead>
                    <tbody>
                      {g.rows.map((r) => (
                        <Row key={r.languageCode} r={r} languageName={languageName} />
                      ))}
                    </tbody>
                  </table>
                </div>
                {g.translator.kind === "llm" ? (
                  <LimitationNote>
                    The AI translator&rsquo;s clean set keeps only drafts that passed our checks when composed, so its clean pass rate is high by
                    construction. The &ldquo;drafts that passed when composed&rdquo; column is the fairer number. These are machine translations that were
                    not reviewed by a professional translator.
                  </LimitationNote>
                ) : null}
              </article>
            ))}
            <p className="text-xs text-muted-foreground">
              Run {new Date(board.run.runAt).toUTCString()} · code {board.run.gitSha.slice(0, 7)} · generator <ModelName id={board.run.generator} /> ·
              checker <ModelName id={board.run.verifier} />
            </p>
          </Section>

          <Section id="shared-h" title="Same English sources, alert type by alert type">
            {board.shared ? (
              <>
                <p className="max-w-3xl text-sm text-muted-foreground">
                  Each row is one English FCC template. {board.shared.sharedTypes.length} of {board.shared.allTypes.length} alert types have a clean
                  text in every column; the shared pass rate counts only those.
                </p>
                <div className="overflow-x-auto rounded-lg border border-border" role="region" tabIndex={0} aria-label="Same English sources, scrollable table">
                  <table className="w-full border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-border text-left">
                        <th scope="col" className="p-2 font-medium">Alert type</th>
                        {board.shared.columns.map((c) => (
                          <th key={c.languageCode} scope="col" className="p-2 font-medium">
                            {languageName(c.languageCode)}
                            <span className="block text-xs font-normal text-muted-foreground">{c.translator.label}</span>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {board.shared.allTypes.map((t) => (
                        <tr key={t} className="border-b border-border">
                          <th scope="row" className="p-2 text-left font-medium">
                            <Link href={`/coverage/${t}`} className="underline underline-offset-2 hover:no-underline">
                              {t.replace(/_/g, " ")}
                            </Link>
                          </th>
                          {board.shared!.columns.map((c) => (
                            <td key={c.languageCode} className="p-2">
                              <StatusWord status={board.shared!.status[t]![c.languageCode] ?? null} />
                            </td>
                          ))}
                        </tr>
                      ))}
                      <tr>
                        <th scope="row" className="p-2 text-left font-medium">Shared alert types passed</th>
                        {board.shared.columns.map((c) => (
                          <td key={c.languageCode} className="p-2 tabular-nums">
                            {formatRate(c.sharedPassed)}
                          </td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                Needs the per-case files (<code>data/harness/cases-&lt;code&gt;.json</code>) for at least two measured languages
                {board.missingCaseFiles.length ? `; missing for: ${board.missingCaseFiles.join(", ")}` : ""}.
              </p>
            )}
          </Section>
        </>
      )}

      <Section id="limits-h" title="What this comparison cannot tell you">
        <ul className="max-w-3xl list-disc space-y-1 pl-5 text-sm">
          <li>
            The test lab runs the AI translator only for languages with no FCC template (Bengali, the demo language), and FCC templates for the
            others, so the two translators are scored in different languages. Differences mix the translator with the language.
          </li>
          <li>&ldquo;Passed automated checks&rdquo; is not a guarantee that a translation is correct or safe.</li>
          <li>Seeded errors are planted on purpose; this does not measure how often real translators make mistakes.</li>
        </ul>
        <ul className="max-w-3xl space-y-2 text-sm">
          <li className="flex items-start gap-2">
            <PlannedTag className="shrink-0" /> Same-language comparison: run the AI translator on a language that also has FCC templates.
          </li>
          <li className="flex items-start gap-2">
            <PlannedTag className="shrink-0" /> Several model ids or vendors side by side: each test-lab run uses one generator model, and the repo keeps
            one run.
          </li>
        </ul>
        <p className="text-sm">
          <Link href="/analytics" className="text-lm-accent underline underline-offset-2 hover:no-underline">
            Analytics &amp; Testing
          </Link>{" "}
          has every miss and the rules-only comparison.{" "}
          <Link href="/coverage" className="text-lm-accent underline underline-offset-2 hover:no-underline">
            Coverage matrix
          </Link>{" "}
          shows which languages have templates and glossaries.
        </p>
      </Section>
    </div>
  );
}
