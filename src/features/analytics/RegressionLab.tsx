"use client";

import Link from "next/link";
import { ArrowRight, CircleX, FlaskConical, ShieldCheck } from "lucide-react";
import { useMemo, useState } from "react";
import { CorruptionTypeSchema, type CorruptionType, type LanguageMetrics } from "@/contracts";
import { ablationNarrative } from "@/core/metrics/summarize";
import { LimitationNote } from "@/components/common/LimitationNote";
import { MetricTile } from "@/components/common/MetricTile";
import { ModelName } from "@/components/common/ModelName";
import { DetailList, DetailRow, Panel, PanelBody, PanelFooter, PanelHeader } from "@/components/common/Panel";
import { SegmentedControl } from "@/components/common/SegmentedControl";
import { DataTable, dataTableColumns } from "@/components/data/DataTable";
import { buttonVariants } from "@/components/ui/button";
import { ANSWER_KEY_TEXT, LENGTH_EXPLANATION, splitSentence } from "@/features/honesty/metricsView";
import { useHealth } from "@/hooks/api";
import { routes } from "@/lib/routes";
import { cn } from "cn";
import { ciText, countOf, formatEt, pctOf, shortSha } from "./format";
import {
  ALL,
  GATE_HINT,
  GATE_LABEL,
  OUTCOME_LABEL,
  caseViews,
  checkLabel,
  corruptionLabel,
  falsePositiveItems,
  labTotals,
  missedErrors,
  outcomeCounts,
  selectLanguages,
  typeRows,
  type CaseOutcome,
  type CaseView,
  type LabGate,
  type LanguageFilter,
  type MissItem,
} from "./labModel";
import { CASES_FILE, HARNESS_COMMAND, METRICS_FILE, type LabData, type PlanLanguage } from "./plan";
import { Chip, CommandBlock, IntervalBar, OutcomeTag, RateCell } from "./parts";

/** What each planted error does, in the words of src/core/harness/corrupt.ts. */
const SEEDED_WHAT: Record<CorruptionType, string> = {
  remove_negation: 'Every sourced "do not" word is deleted, so a prohibition reads as an instruction.',
  reverse_direction: "A direction word is swapped for its opposite.",
  change_location: "A place name is swapped for a different place.",
  change_time: "A time is moved by one hour.",
  change_number: "A number is changed by one.",
  remove_action: "The sentence with the protective action is deleted.",
  change_hazard: "The hazard word is swapped for a different hazard.",
  wrong_hazard_transplant: "The whole text is replaced with the translation for a different alert type.",
};
const SEEDED_TYPES = CorruptionTypeSchema.options.map((t) => [corruptionLabel(t), SEEDED_WHAT[t]] as const);

type CaseRowView = CaseView & { languageName: string };
const col = dataTableColumns<CaseRowView>();
const CASE_COLUMNS = [
  col.accessor((r) => OUTCOME_LABEL[r.outcome], { id: "outcome", header: "Outcome", cell: (c) => <OutcomeTag outcome={c.row.original.outcome} /> }),
  col.accessor("label", { header: "Planted error" }),
  col.accessor("languageName", { header: "Language" }),
  col.accessor("id", { header: "Case", meta: { mono: true } }),
  col.accessor((r) => r.failedCheckIds.map(checkLabel).join(", "), {
    id: "failed",
    header: "Checks that failed",
    cell: (c) => (c.getValue() ? <span className="text-steel">{c.getValue() as string}</span> : <span className="text-steel/70">None recorded</span>),
  }),
];

const OUTCOME_FILTERS: (CaseOutcome | typeof ALL)[] = [ALL, "missed", "detected", "false_positive", "clean_passed", "not_applicable"];

function LangText({ code, children, className }: { code: string; children: React.ReactNode; className?: string }) {
  return (
    <p lang={code} className={cn("text-[0.9375rem] leading-6 break-words text-ink", className)}>
      {children}
    </p>
  );
}

function MissCard({ item, languageName, tone }: { item: MissItem; languageName: string; tone: "crimson" | "hazard" }) {
  return (
    <li className="space-y-1.5 px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <Chip tone={tone}>{item.label}</Chip>
        <span className="text-xs text-steel">{languageName}</span>
        <span className="mono text-[0.6875rem] text-steel">{item.caseId}</span>
      </div>
      <LangText code={item.languageCode}>{item.text}</LangText>
      <p className="text-xs leading-5 text-steel">{item.note}</p>
    </li>
  );
}

export function RegressionLab({ data }: { data: LabData }) {
  const { metrics } = data;
  const measured = selectLanguages(metrics, ALL);
  const [language, setLanguage] = useState<LanguageFilter>(ALL);
  const [gate, setGate] = useState<LabGate>("fullGate");
  const [outcome, setOutcome] = useState<CaseOutcome | typeof ALL>(ALL);
  const [type, setType] = useState<string>(ALL);

  const name = (code: string) => data.languageNames[code] ?? code;
  const langs = useMemo(() => selectLanguages(metrics, language), [metrics, language]);
  const totals = useMemo(() => labTotals(langs, gate), [langs, gate]);
  const rows = useMemo(() => typeRows(langs), [langs]);
  const misses = useMemo(() => missedErrors(langs), [langs]);
  const falsePositives = useMemo(() => falsePositiveItems(langs), [langs]);
  const allCases = useMemo(
    () => caseViews(data.cases, langs.map((l) => l.languageCode), gate).map((c) => ({ ...c, languageName: data.languageNames[c.languageCode] ?? c.languageCode })),
    [data.cases, data.languageNames, langs, gate],
  );
  const counts = useMemo(() => outcomeCounts(allCases), [allCases]);
  const caseTypes = useMemo(() => [...new Map(allCases.map((c) => [c.type, c.label])).entries()], [allCases]);
  const shownCases = useMemo(
    () => allCases.filter((c) => (outcome === ALL || c.outcome === outcome) && (type === ALL || c.type === type)),
    [allCases, outcome, type],
  );

  if (!metrics || measured.length === 0 || !totals) return <LabNotMeasured data={data} />;

  const rulesMisses = allCases.filter((c) => c.outcome === "missed");
  const casesMissing = langs.filter((l) => data.casesState[l.languageCode] !== "ok");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <SegmentedControl
          label="Language"
          value={language}
          onChange={setLanguage}
          options={[
            ...(measured.length > 1 ? [{ value: ALL as LanguageFilter, label: "All languages", count: measured.length }] : []),
            ...measured.map((l) => ({ value: l.languageCode as LanguageFilter, label: name(l.languageCode), count: l.corrupted.overall.fullGate.n })),
          ]}
        />
        <SegmentedControl
          label="Gate"
          value={gate}
          onChange={setGate}
          options={[
            { value: "fullGate", label: GATE_LABEL.fullGate },
            { value: "rulesOnly", label: GATE_LABEL.rulesOnly },
          ]}
        />
        <p className="text-xs text-steel">
          {GATE_HINT[gate]}. {langs.length > 1 ? `Counts are added across ${langs.length} languages; intervals are recomputed on the totals.` : null}
        </p>
      </div>

      <Panel className="overflow-hidden" aria-labelledby="lab-headline">
        <div className="grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <div className="space-y-3 border-b border-hairline p-5 lg:border-r lg:border-b-0">
            <h2 id="lab-headline" className="eyebrow">
              False-pass rate · {GATE_LABEL[gate].toLowerCase()}
            </h2>
            <p className="flex flex-wrap items-baseline gap-x-3">
              <span data-testid="false-pass-rate" className={cn("mono text-4xl leading-none font-semibold tracking-[-0.03em]", totals.missed > 0 ? "text-crimson" : "text-ink")}>
                {pctOf(totals.falsePass.rate, "bad")}
              </span>
              <span className="text-[0.8125rem] text-ink">
                {totals.missed} of {totals.corrupted} planted errors passed the checks
              </span>
            </p>
            <div className="space-y-1">
              <IntervalBar rate={totals.falsePass} tone={totals.missed > 0 ? "crimson" : "steel"} />
              <div aria-hidden className="mono flex justify-between text-[0.625rem] text-steel">
                <span>0%</span>
                <span>50%</span>
                <span>100%</span>
              </div>
            </div>
            <p className="mono text-xs text-steel">{ciText(totals.falsePass)} (Wilson)</p>
            <p className="text-xs leading-5 text-steel">
              A planted error that passes is the failure that matters most. This is measured on errors we planted on purpose, not on mistakes real translators make.
            </p>
            <p className="text-xs leading-5 text-steel">Passing automated checks is not a guarantee of safety.</p>
          </div>
          <div className="grid grid-cols-2 gap-px bg-hairline sm:grid-cols-3">
            <MetricTile label="Clean translations" value={totals.clean} detail="Unmodified reference texts" />
            <MetricTile label="Corrupted translations" value={totals.corrupted} detail={totals.notApplicable > 0 ? `${totals.notApplicable} more could not be planted` : "One planted error each"} />
            <MetricTile
              label="Errors detected"
              value={totals.detected.k}
              unit={`of ${totals.detected.n}`}
              detail={`${pctOf(totals.detected.rate, "good")} · ${ciText(totals.detected)}`}
            />
            <MetricTile
              label="Errors missed"
              value={totals.missed}
              unit={`of ${totals.corrupted}`}
              tone={totals.missed > 0 ? "crimson" : "default"}
              detail={totals.missed > 0 ? "Every one is listed below" : "None on this test set"}
              href="#missed"
            />
            <MetricTile
              label="False positives"
              value={totals.falsePositives.k}
              unit={`of ${totals.falsePositives.n} clean`}
              tone={totals.falsePositives.k > 0 ? "hazard" : "default"}
              detail={totals.falsePositives.n > 0 ? `${pctOf(totals.falsePositives.rate, "bad")} · ${ciText(totals.falsePositives)}` : "No clean texts tested"}
              href="#false-positives"
            />
            {totals.needsHuman === null ? (
              <MetricTile label="Sent to human review" state="not_measured" emptyText="Not tracked for rules only" />
            ) : (
              <MetricTile label="Sent to human review" value={totals.needsHuman} unit="clean texts" detail="Counted inside false positives" />
            )}
          </div>
        </div>
      </Panel>

      <Panel id="missed" aria-labelledby="missed-h" className={cn("scroll-mt-4", (gate === "fullGate" ? misses.length : totals.missed) > 0 && "border-crimson/45")}>
        <PanelHeader
          id="missed-h"
          title={`Errors missed (${totals.missed})`}
          description={`Planted errors that passed ${gate === "fullGate" ? "the full gate" : "the rule checks alone"}. Nothing is left out.`}
          badges={
            totals.missed > 0 ? (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-crimson">
                <CircleX aria-hidden className="size-3.5" />
                Weakness
              </span>
            ) : null
          }
        />
        {gate === "fullGate" ? (
          misses.length > 0 ? (
            <ul aria-label="Errors missed by the full gate" className="divide-y divide-hairline">
              {misses.map((m) => (
                <MissCard key={`${m.languageCode}:${m.caseId}`} item={m} languageName={name(m.languageCode)} tone="crimson" />
              ))}
            </ul>
          ) : (
            <PanelBody>
              <p className="text-[0.8125rem] leading-5 text-steel">
                No planted error passed the full gate in this run ({countOf(totals.detected)} detected). That is a result on this test set, not a guarantee: with {totals.corrupted} cases the
                true miss rate could still be as high as {ciText(totals.falsePass)?.split(" to ")[1]}.
              </p>
            </PanelBody>
          )
        ) : rulesMisses.length > 0 ? (
          <ul aria-label="Errors missed by the rule checks alone" className="divide-y divide-hairline">
            {rulesMisses.map((c) => (
              <li key={`${c.languageCode}:${c.id}`} className="space-y-1.5 px-4 py-3">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <Chip tone="crimson">{c.label}</Chip>
                  <span className="text-xs text-steel">{c.languageName}</span>
                  <span className="mono text-[0.6875rem] text-steel">{c.id}</span>
                </div>
                {c.text ? <LangText code={c.languageCode}>{c.text}</LangText> : null}
                {c.description ? <p className="text-xs leading-5 text-steel">{c.description}</p> : null}
              </li>
            ))}
          </ul>
        ) : (
          <PanelBody>
            <p className="text-[0.8125rem] leading-5 text-steel">
              {totals.missed === 0
                ? "No planted error passed the rule checks alone in this run."
                : `${totals.missed} planted errors passed the rule checks alone. They are counted from the metrics file; the per-case file needed to list them is not available for this selection.`}
            </p>
          </PanelBody>
        )}
      </Panel>

      <Panel aria-labelledby="types-h">
        <PanelHeader
          id="types-h"
          title="Detection by planted error type"
          description="Full gate next to the rule checks alone. Dot: measured rate. Band: 95% Wilson interval."
          actions={
            <div aria-hidden className="hidden items-center gap-3 text-[0.6875rem] text-steel sm:flex">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-signal" />
                Full gate
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-steel" />
                Rules only
              </span>
            </div>
          }
        />
        <PanelBody flush className="overflow-x-auto">
          <table aria-label="Detection rate by planted error type" className="w-full min-w-[44rem] border-collapse text-left text-[0.8125rem]">
            <thead>
              <tr className="border-b border-hairline text-xs text-steel">
                <th scope="col" className="h-8 px-4 font-medium">Planted error</th>
                <th scope="col" className="h-8 px-3 text-right font-medium">Tested</th>
                <th scope="col" className="h-8 px-3 font-medium">Full gate detected</th>
                <th scope="col" className="h-8 px-3 font-medium">Rules only detected</th>
                <th scope="col" className="h-8 px-3 text-right font-medium">AI check adds</th>
                <th scope="col" className="h-8 px-4 text-right font-medium">Missed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {rows.map((r) => (
                <tr key={r.type} className="align-top">
                  <th scope="row" className="px-4 py-3 font-normal text-ink">
                    {r.label}
                    {r.notApplicable > 0 ? <span className="block text-[0.6875rem] text-steel">{r.notApplicable} texts where it could not be planted</span> : null}
                  </th>
                  <td className="mono px-3 py-3 text-right text-ink">{r.fullGate.n}</td>
                  <td className="px-3 py-3"><RateCell rate={r.fullGate} kind="good" tone="signal" /></td>
                  <td className="px-3 py-3"><RateCell rate={r.rulesOnly} kind="good" tone="steel" /></td>
                  <td className="mono px-3 py-3 text-right text-steel">
                    {r.aiAddsPoints === null ? "n/a" : `${r.aiAddsPoints > 0 ? "+" : ""}${r.aiAddsPoints.toFixed(1)} pts`}
                  </td>
                  <td className={cn("mono px-4 py-3 text-right", r.missedFull > 0 ? "font-semibold text-crimson" : "text-steel")}>
                    {r.fullGate.n === 0 ? "n/a" : r.missedFull}
                    {r.missedFull > 0 ? <span className="sr-only"> missed by the full gate</span> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </PanelBody>
        <PanelFooter className="justify-start">
          <ul className="space-y-0.5">
            {langs.map((l) => (ablationNarrative(l) ? <li key={l.languageCode}>{name(l.languageCode)}: {ablationNarrative(l)}</li> : null))}
          </ul>
        </PanelFooter>
      </Panel>

      <div className="grid items-start gap-6 xl:grid-cols-2">
        <FalsePositives langs={langs} items={falsePositives} data={data} name={name} />
        <RunRecord data={data} langs={langs} name={name} />
      </div>

      <Panel aria-labelledby="cases-h">
        <PanelHeader id="cases-h" title="Case explorer" description={`Every recorded case under ${GATE_LABEL[gate].toLowerCase()}. Open a row to read the text that was checked.`} />
        {allCases.length === 0 ? (
          <PanelBody>
            <p className="text-[0.8125rem] leading-5 text-steel">
              The per-case file ({CASES_FILE}) is not available for this selection, so cases cannot be listed. The totals above come from the metrics file.
            </p>
          </PanelBody>
        ) : (
          <DataTable
            label="Harness cases"
            columns={CASE_COLUMNS}
            data={shownCases}
            getRowId={(r) => `${r.languageCode}:${r.id}`}
            searchable
            searchPlaceholder="Search cases"
            pageSize={12}
            toolbar={
              <>
                <SegmentedControl
                  label="Outcome"
                  value={outcome}
                  onChange={setOutcome}
                  options={OUTCOME_FILTERS.map((o) => ({ value: o, label: o === ALL ? "All" : OUTCOME_LABEL[o], count: o === ALL ? allCases.length : counts[o] }))}
                />
                <label className="inline-flex items-center gap-1.5 text-xs text-steel">
                  Planted error
                  <select value={type} onChange={(e) => setType(e.target.value)} className="h-7 rounded-md border border-hairline bg-well px-2 text-xs text-ink">
                    <option value={ALL}>All types</option>
                    {caseTypes.map(([t, label]) => (
                      <option key={t} value={t}>{label}</option>
                    ))}
                  </select>
                </label>
              </>
            }
            renderExpanded={(r) => (
              <div className="space-y-1.5 px-2 py-1">
                {r.text ? <LangText code={r.languageCode}>{r.text}</LangText> : <p className="text-xs text-steel">The text was not recorded for this case.</p>}
                {r.description ? <p className="text-xs leading-5 text-steel">{r.description}</p> : null}
                <p className="mono text-[0.6875rem] text-steel">
                  {r.alertTypeKey ? `${r.alertTypeKey.replace(/_/g, " ")} · ` : ""}recorded status: {r.status.replace(/_/g, " ")}
                </p>
              </div>
            )}
            empty="No case matches these filters."
          />
        )}
        {casesMissing.length > 0 && allCases.length > 0 ? (
          <PanelFooter className="justify-start">
            Not listed: {casesMissing.map((l) => `${name(l.languageCode)} (${data.casesState[l.languageCode] === "mismatch" ? "its per-case file is from a different run than the metrics file" : "no per-case file"})`).join("; ")}.
          </PanelFooter>
        ) : null}
      </Panel>

      <TryIt />
    </div>
  );
}

function FalsePositives({ langs, items, data, name }: { langs: LanguageMetrics[]; items: MissItem[]; data: LabData; name: (c: string) => string }) {
  const splits = langs.map((l) => ({ l, split: data.falseAlarmSplits[l.languageCode] ?? null })).filter((x) => x.split);
  const lengthOnly = splits.some((x) => (x.split?.lengthOnly ?? 0) > 0);
  const officialBlocked = langs.some((l) => l.answerKey === "fcc_human" && l.clean.falseAlarms.fullGate.k > 0);
  return (
    <Panel id="false-positives" aria-labelledby="fp-h" className="scroll-mt-4">
      <PanelHeader id="fp-h" title={`False positives (${items.length})`} description="Clean translations the full gate did not pass: blocked, or sent to human review." />
      <PanelBody className="space-y-3">
        {officialBlocked ? (
          <div className="rounded-lg border border-hazard/40 bg-hazard/10 px-3 py-2.5">
            <p className="text-[0.8125rem] font-medium text-ink">Why would an official FCC translation fail our checks?</p>
            <p className="mt-1 text-xs leading-5 text-steel">
              The clean texts here are official FCC human translations. When one is not passed, the gate found something worth a person&apos;s look, such as a text longer than a phone alert carries or a
              term that differs from our sourced glossary. It does not mean the official translation is wrong. Each case is listed with the reason.
            </p>
          </div>
        ) : null}
        {splits.map(({ l, split }) => (
          <p key={l.languageCode} className="text-[0.8125rem] leading-5 text-steel">
            <span className="text-ink">{name(l.languageCode)}:</span> {splitSentence(split!)}
          </p>
        ))}
        {lengthOnly ? <LimitationNote className="text-xs">{LENGTH_EXPLANATION}</LimitationNote> : null}
        {items.length === 0 ? <p className="text-[0.8125rem] leading-5 text-steel">Every clean translation in this selection passed the full gate.</p> : null}
      </PanelBody>
      {items.length > 0 ? (
        <details className="group border-t border-hairline">
          <summary className="cursor-pointer px-4 py-2.5 text-[0.8125rem] font-medium text-ink">Read all {items.length}</summary>
          <ul aria-label="Clean translations not passed" className="divide-y divide-hairline border-t border-hairline">
            {items.map((m) => (
              <MissCard key={`${m.languageCode}:${m.caseId}`} item={m} languageName={name(m.languageCode)} tone="hazard" />
            ))}
          </ul>
        </details>
      ) : null}
    </Panel>
  );
}

function RunRecord({ data, langs, name }: { data: LabData; langs: LanguageMetrics[]; name: (c: string) => string }) {
  const m = data.metrics!;
  const notRecorded = <span className="text-steel">Not recorded in the run file</span>;
  return (
    <Panel aria-labelledby="run-h">
      <PanelHeader id="run-h" title="Run record" description={`From ${METRICS_FILE}. One run is on record: each run overwrites the file, and its history is in git.`} />
      <PanelBody className="space-y-4">
        <DetailList>
          <DetailRow label="Run finished" mono>{formatEt(m.runAt)}</DetailRow>
          <DetailRow label="Code version" mono>{shortSha(m.gitSha)}</DetailRow>
          <DetailRow label="Generator model">
            <ModelName id={m.modelIds.generator} fallback="Not recorded" />
            {m.modelIds.generator ? <span className="mono block text-[0.6875rem] text-steel">{m.modelIds.generator}</span> : null}
          </DetailRow>
          <DetailRow label="Verifier model">
            <ModelName id={m.modelIds.verifier} fallback="Not recorded" />
            {m.modelIds.verifier ? <span className="mono block text-[0.6875rem] text-steel">{m.modelIds.verifier}</span> : null}
          </DetailRow>
          <DetailRow label="Prompt version">
            {notRecorded}
            {data.promptVersion ? <span className="mono block text-[0.6875rem] text-steel">this build ships {data.promptVersion}</span> : null}
          </DetailRow>
          <DetailRow label="Glossary version">
            {notRecorded}
            <span className="block text-[0.6875rem] text-steel">Glossaries are files in content/glossary; git has their history</span>
          </DetailRow>
          <DetailRow label="Sampling seed and limit">{notRecorded}</DetailRow>
        </DetailList>
        <div>
          <h3 className="eyebrow mb-2">Test corpus</h3>
          <ul className="divide-y divide-hairline rounded-lg border border-hairline">
            {langs.map((l) => (
              <li key={l.languageCode} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-3 py-2 text-[0.8125rem]">
                <span className="text-ink">{name(l.languageCode)}</span>
                <span className="mono text-xs text-steel">
                  {l.clean.n} clean · {l.corrupted.overall.fullGate.n} corrupted
                </span>
                <span className="w-full text-xs text-steel">Clean texts: {ANSWER_KEY_TEXT[l.answerKey]}</span>
              </li>
            ))}
          </ul>
        </div>
        {m.limitations.length > 0 ? (
          <div>
            <h3 className="eyebrow mb-2">Notes recorded by this run</h3>
            <ul className="list-disc space-y-1 pl-5 text-xs leading-5 text-steel marker:text-steel/60">
              {m.limitations.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </div>
        ) : null}
        <p className="text-xs leading-5 text-steel">{m.method}</p>
      </PanelBody>
    </Panel>
  );
}

function TryIt() {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-hairline px-4 py-3">
      <p className="flex items-center gap-2 text-[0.8125rem] text-steel">
        <FlaskConical aria-hidden className="size-4 shrink-0 text-steel" />
        Do not take the numbers on trust. Plant an error yourself and run the real checks on it.
      </p>
      <Link href={routes.breakIt()} className={buttonVariants({ variant: "outline", size: "sm" })}>
        Break it yourself
        <ArrowRight aria-hidden />
      </Link>
    </div>
  );
}

function PlanRow({ p }: { p: PlanLanguage }) {
  return (
    <tr className="align-top">
      <th scope="row" className="px-4 py-2.5 font-normal text-ink">{p.name}</th>
      <td className="px-3 py-2.5 text-steel">
        {ANSWER_KEY_TEXT[p.answerKey]}
        {p.fccCleanTexts !== null ? <span className="mono block text-[0.6875rem]">{p.fccCleanTexts} alert types available</span> : <span className="block text-[0.6875rem]">Composed during the run; only drafts that pass are kept</span>}
      </td>
      <td className="mono px-3 py-2.5 text-right text-ink">
        {p.negationWords.sourced}
        <span className="text-steel">/{p.negationWords.total}</span>
      </td>
      <td className="mono px-4 py-2.5 text-right text-ink">
        {p.glossary.sourced}
        <span className="text-steel">/{p.glossary.total}</span>
      </td>
    </tr>
  );
}

/** The lab before any live run: no numbers at all, the plan, and the exact command that produces them. */
export function LabNotMeasured({ data }: { data: LabData }) {
  const health = useHealth();
  const models = health.data?.models;
  return (
    <div className="space-y-6">
      <Panel aria-labelledby="nm-h" className="overflow-hidden">
        <div className="grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <div className="space-y-3 border-b border-hairline p-5 lg:border-r lg:border-b-0">
            <p className="eyebrow">Translation regression lab</p>
            <h2 id="nm-h" className="text-2xl leading-8 font-semibold tracking-[-0.02em] text-ink">
              Not measured yet.
            </h2>
            <p className="text-[0.8125rem] leading-5 text-ink">We will publish every miss. The test run is pending.</p>
            <p className="text-[0.8125rem] leading-5 text-steel">
              Until a live run writes its results there are no catch rates to show, and we do not show sample numbers. Every tile on this screen reads the run&apos;s own output file and nothing else.
            </p>
            <p className="text-xs leading-5 text-steel">Passing automated checks is not a guarantee of safety.</p>
            {data.metricsProblem ? <LimitationNote className="text-xs">{data.metricsProblem}</LimitationNote> : null}
          </div>
          <div className="grid grid-cols-2 gap-px bg-hairline sm:grid-cols-3">
            {["Clean translations", "Corrupted translations", "Errors detected", "Errors missed", "False-pass rate", "False positives"].map((label) => (
              <MetricTile key={label} label={label} state="not_measured" />
            ))}
          </div>
        </div>
      </Panel>

      <Panel aria-labelledby="cmd-h">
        <PanelHeader id="cmd-h" title="How this gets measured" description="One command, run by a person with model keys. It is not run from this screen." />
        <PanelBody className="space-y-3">
          <CommandBlock command={HARNESS_COMMAND} label="Command that runs the test lab" />
          <DetailList>
            <DetailRow label="Writes" mono>
              {METRICS_FILE}
              <span className="block">{CASES_FILE}</span>
            </DetailRow>
            <DetailRow label="Generator model on this server">
              {health.isPending ? "Checking" : <ModelName id={models?.generator} fallback="No model key configured" />}
            </DetailRow>
            <DetailRow label="Verifier model on this server">
              {health.isPending ? "Checking" : <ModelName id={models?.verifier} fallback="No model key configured" />}
            </DetailRow>
            <DetailRow label="Prompt version in this build" mono>
              {data.promptVersion ?? "Not recorded"}
            </DetailRow>
          </DetailList>
          {health.isError ? <p className="text-xs text-steel">The server&apos;s model status could not be loaded, so the models are not named here.</p> : null}
        </PanelBody>
      </Panel>

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel aria-labelledby="plan-h">
          <PanelHeader id="plan-h" title="Test corpus" description="Read from the files the test lab uses. Word counts are sourced entries out of all entries on file; none of this is a result." />
          <PanelBody flush className="overflow-x-auto">
            {data.plan.length === 0 ? (
              <p className="px-4 py-3 text-[0.8125rem] text-steel">No language is configured yet.</p>
            ) : (
              <table aria-label="Planned test corpus by language" className="w-full border-collapse text-left text-[0.8125rem]">
                <thead>
                  <tr className="border-b border-hairline text-xs text-steel">
                    <th scope="col" className="h-8 px-4 font-medium">Language</th>
                    <th scope="col" className="h-8 px-3 font-medium">Clean translations</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">&quot;Do not&quot; words</th>
                    <th scope="col" className="px-4 py-2 text-right font-medium">Glossary terms</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {data.plan.map((p) => (
                    <PlanRow key={p.code} p={p} />
                  ))}
                </tbody>
              </table>
            )}
          </PanelBody>
          <PanelFooter className="justify-start">Up to 80 planted errors per language, sampled with a fixed seed so a rerun tests the same cases.</PanelFooter>
        </Panel>

        <Panel aria-labelledby="seeded-h">
          <PanelHeader id="seeded-h" title="Errors the lab plants" description="Each one changes a clean translation in a way that could hurt someone." />
          <PanelBody flush>
            <ul className="divide-y divide-hairline">
              {SEEDED_TYPES.map(([label, what]) => (
                <li key={label} className="grid gap-x-4 gap-y-0.5 px-4 py-2 text-[0.8125rem] sm:grid-cols-[11rem_1fr]">
                  <span className="text-ink">{label}</span>
                  <span className="text-steel">{what}</span>
                </li>
              ))}
            </ul>
          </PanelBody>
        </Panel>
      </div>

      <Panel aria-labelledby="report-h">
        <PanelHeader id="report-h" title="What the run will report" description="The same layout fills in once the output file exists." />
        <PanelBody>
          <ul className="grid gap-x-8 gap-y-2 text-[0.8125rem] leading-5 text-steel sm:grid-cols-2">
            {[
              ["Errors missed", "Every planted error that passed, listed with its text. Shown first, in red."],
              ["False-pass rate", "Missed out of tested, with a 95% Wilson interval. Never rounded in our favor."],
              ["False positives", "Clean translations that were blocked or sent to a person, with the reason."],
              ["Rules only next to the full gate", "So you can see what the AI check adds, per error type."],
            ].map(([t, d]) => (
              <li key={t} className="flex gap-2">
                <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-steel" />
                <span>
                  <span className="text-ink">{t}.</span> {d}
                </span>
              </li>
            ))}
          </ul>
        </PanelBody>
      </Panel>

      <TryIt />
    </div>
  );
}
