import Link from "next/link";
import { LimitationNote } from "@/components/common/LimitationNote";
import { SourceLink } from "@/components/common/SourceLink";
import { StatusChip } from "./CoverageCell";
import type { CoverageData } from "./loadCoverage";
import { CELL_LABEL, type Cell, type CellStatus, type LanguageColumn } from "./matrix";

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

function cellDetail(cell: Cell): string[] {
  const out: string[] = [];
  if (cell.glossaryMatches) out.push(`${cell.glossaryMatches.length} glossary ${cell.glossaryMatches.length === 1 ? "term" : "terms"}`);
  if (cell.harnessCases !== null) out.push(`${cell.harnessCases} harness ${cell.harnessCases === 1 ? "case" : "cases"}`);
  return out;
}

function cellLabel(alertTitle: string, l: LanguageColumn, cell: Cell): string {
  return [`${alertTitle}, ${l.name}: ${CELL_LABEL[cell.status]}`, ...cellDetail(cell)].join(", ");
}

const LEGEND: { status: CellStatus; text: string }[] = [
  { status: "fcc_template", text: "The FCC published an official template for this alert type in this language." },
  { status: "template_flagged", text: "The FCC file has a row for it, but the row is wrong for its label, so we do not use it." },
  { status: "glossary_only", text: "No FCC template. Our research teammates sourced a glossary for this language; the count is how many sourced terms appear in this alert type's English template." },
  { status: "none", text: "No FCC template and no glossary in the repo." },
];

export function CoverageView({ data, uncovered }: { data: CoverageData; uncovered: { code: string; name: string }[] }) {
  const { matrix } = data;
  const targets = matrix.languages.filter((l) => !l.isSource);
  const glossaryLangs = targets.filter((l) => l.glossarySourced !== null);
  const harnessLangs = [...new Set(Object.values(matrix.cells).flatMap((row) => Object.entries(row).filter(([, c]) => c.harnessCases !== null).map(([id]) => id)))];
  return (
    <div className="space-y-10 py-6">
      <header className="max-w-3xl space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Coverage matrix</h1>
        <p className="text-xs text-muted-foreground">
          For every FCC alert type and language: is there an official FCC template, only a sourced glossary, or nothing? Built only from files in this
          repo. Select a cell to see the template text and matching glossary terms.
        </p>
      </header>

      <Section id="summary-h" title="At a glance">
        <ul className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <li className="rounded-lg border border-border bg-card p-3">
            <span className="block text-2xl font-semibold tabular-nums">{matrix.totals.alertTypes}</span> FCC alert types
          </li>
          <li className="rounded-lg border border-border bg-card p-3">
            <span className="block text-2xl font-semibold tabular-nums">{matrix.totals.usableTemplates}</span> usable FCC template rows (of {matrix.totals.templateRows}, English included)
          </li>
          <li className="rounded-lg border border-border bg-card p-3">
            <span className="block text-2xl font-semibold tabular-nums">{glossaryLangs.length}</span> languages with a sourced glossary
            {glossaryLangs.length ? ` (${glossaryLangs.map((l) => l.name).join(", ")})` : ""}
          </li>
          <li className="rounded-lg border border-border bg-card p-3">
            <span className="block text-2xl font-semibold tabular-nums">{harnessLangs.length}</span> languages with harness cases
            {harnessLangs.length === 0 ? <span className="block text-xs text-muted-foreground">No harness run is in the repo yet.</span> : null}
          </li>
        </ul>
        {matrix.totals.flaggedTemplates > 0 ? (
          <LimitationNote>
            {matrix.totals.flaggedTemplates} FCC row{matrix.totals.flaggedTemplates === 1 ? " is" : "s are"} flagged: the text does not match its label in the FCC
            file, so it is shown as &ldquo;{CELL_LABEL.template_flagged}&rdquo; and never used as an answer key.
          </LimitationNote>
        ) : null}
      </Section>

      <Section id="matrix-h" title="Alert type by language">
        <details className="max-w-4xl">
          <summary className="cursor-pointer text-xs text-muted-foreground">How to read this</summary>
          <ul className="mt-2 grid gap-2 text-xs sm:grid-cols-2" aria-label="Legend">
            {LEGEND.map((x) => (
              <li key={x.status} className="flex items-start gap-2">
                <StatusChip status={x.status} className="shrink-0" />
                <span className="text-muted-foreground">{x.text}</span>
              </li>
            ))}
          </ul>
        </details>
        <div className="overflow-x-auto rounded-lg border border-border" tabIndex={0} role="region" aria-label="Alert type by language, scrollable table">
          <table className="w-full border-collapse text-sm">
            <caption className="sr-only">
              FCC alert types (rows) by language (columns). Each cell says FCC template, FCC row flagged, glossary only, or none, with counts.
            </caption>
            <thead>
              <tr className="border-b border-border bg-muted/40">
                <th scope="col" className="sticky left-0 z-10 bg-card p-2 text-left align-bottom font-medium">
                  Alert type
                </th>
                {matrix.languages.map((l) => (
                  <th key={l.id} scope="col" className="min-w-28 p-2 text-left align-bottom font-medium">
                    <span className="block">{l.name}</span>
                    <span className="block text-xs font-normal text-muted-foreground">
                      {l.id} · {matrix.columnTemplateCounts[l.id]}/{matrix.totals.alertTypes} templates
                    </span>
                    {l.glossarySourced !== null ? (
                      <span className="block text-xs font-normal text-muted-foreground">glossary: {l.glossarySourced} sourced</span>
                    ) : null}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {matrix.alertTypes.map((a) => (
                <tr key={a.alertTypeKey} className="border-b border-border last:border-b-0">
                  <th scope="row" className="sticky left-0 z-10 bg-card p-2 text-left align-top font-medium">
                    <Link href={`/coverage/${a.alertTypeKey}`} className="underline underline-offset-2 hover:no-underline">
                      {a.fccTitle}
                    </Link>
                    <span className="block text-xs font-normal text-muted-foreground">
                      templates in {matrix.rowTemplateCounts[a.alertTypeKey]} of {targets.length} languages
                    </span>
                  </th>
                  {matrix.languages.map((l) => {
                    const cell = matrix.cells[a.alertTypeKey]![l.id]!;
                    const detail = cellDetail(cell);
                    return (
                      <td key={l.id} className="p-1.5 align-top">
                        <Link
                          href={`/coverage/${a.alertTypeKey}#lang-${l.id}`}
                          aria-label={cellLabel(a.fccTitle, l, cell)}
                          className="block rounded p-1 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
                        >
                          <StatusChip status={cell.status} />
                          {detail.length ? <span className="mt-1 block text-xs text-muted-foreground">{detail.join(" · ")}</span> : null}
                        </Link>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      {uncovered.length ? (
        <Section id="uncovered-h" title="Census languages with nothing in the repo">
          <details className="max-w-3xl">
            <summary className="cursor-pointer text-xs text-muted-foreground">How to read this</summary>
            <p className="mt-2 text-xs text-muted-foreground">
            These American Community Survey language categories (table B16001, as mapped in Last Mile&rsquo;s Census language list) have no FCC
            template, no sourced glossary and no harness cases here, so every alert type is &ldquo;none&rdquo; for them ({uncovered.length} categories).
          </p>
          </details>
          <ul className="flex max-w-4xl flex-wrap gap-2 text-sm">
            {uncovered.map((u) => (
              <li key={u.code} className="rounded border border-border px-2 py-0.5">
                {u.name}
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      <Section id="sources-h" title="Where these numbers come from">
        <ul className="max-w-3xl list-disc space-y-1 pl-5 text-sm">
          <li>
            FCC templates: <code>data/fcc/templates.json</code>, parsed from the FCC&rsquo;s{" "}
            {data.sourceUrl ? <SourceLink href={data.sourceUrl}>multilingual WEA template file</SourceLink> : "multilingual WEA template file"}
            {data.retrievedAt ? ` (retrieved ${data.retrievedAt})` : ""}.
          </li>
          <li>
            Glossaries: <code>content/glossary/&lt;code&gt;.json</code>, written by research teammates with a source for every term. Only terms marked
            &ldquo;sourced&rdquo; count; terms still under review do not.
          </li>
          <li>
            Harness cases: <code>data/harness/cases-&lt;code&gt;.json</code>, written only by a live test-lab run. Counts are clean texts plus seeded
            errors that applied. Results are on the <Link href="/scoreboard" className="text-lm-accent underline underline-offset-2 hover:no-underline">translator scoreboard</Link>.
          </li>
          <li>A template existing is not a check passing: this page shows what material exists, not whether any translation is correct.</li>
        </ul>
        {data.harnessUnreadable.length ? (
          <LimitationNote>These harness files could not be read and are not counted: {data.harnessUnreadable.join(", ")}.</LimitationNote>
        ) : null}
      </Section>
    </div>
  );
}
